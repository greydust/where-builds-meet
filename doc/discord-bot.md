# Where Builds Meet Discord bot

Use `/wbm` with the `question` option in a server channel where Discord allows the command. Discord shows a processing indicator only to the person who submitted the command. The bot treats each request as a standalone question and sends a single DM with the question first and the answer second. Its scope is Where Winds Meet builds, including gear, stats, rotations, and damage calculations. Other questions get a short rejection by DM. Ordinary messages, mentions, and follow-up DMs are ignored. If DMs are closed, the bot explains that in the private command response.

## Discord and model credentials

Enable Guild Install on the Discord application and invite it to each server using the `bot` and `applications.commands` scopes. The service registers `/wbm` globally for guild installs and server interactions. Members need **Use Application Commands** in the channel. Server owners manage access under **Server Settings** → **Integrations** → **Where Builds Meet** → **Manage**. They can restrict `/wbm` by channel, role, or member through [Discord's command permissions](https://docs.discord.com/developers/interactions/application-commands#permissions).

Use an OpenAI project key with Responses API access. To use Pro promotional API credits, use a key from the linked API organization. Discord transmits the submitted question to the bot, which sends it and relevant public repository context to the Responses API. SQLite holds pending text and delivery state and keeps interaction IDs for deduplication for seven days. Discord retains the DMs according to its own settings.

## Question and answer log

Accepted `/wbm` submissions produce a `question_received` event and a `question_finished` event in the CloudWatch Logs group `/wwm/discord-bot/questions-answers`, stream `transcripts`. Both carry the numeric Discord User ID (`discord_user_id`) and interaction ID (`interaction_id`). The finished event has the answer or rejection when one was generated, the inspected commit when applicable, and the delivery outcome. Requests made while the queue is full are recorded with a `busy` outcome. The Discord command description tells users about the 14-day retention.

The EC2 role can write to the log stream. Grant transcript read access to the people responsible for reviewing bot answers. SQLite queues uploads independently of Discord delivery and clears the pending copy after CloudWatch acknowledges it or the 14-day window expires. CloudWatch retries can produce repeat copies of an event. Use `event_id` to deduplicate when querying. The systemd journal records operational events and commit SHAs.

## AWS host

Production runs on a shared Amazon Linux 2023 `t3a.micro` in Ireland. Use the shared host's Session Manager session for bot releases. The host owner manages release activation, credential rotation and the systemd drop-in. Check the current invocation for `discord_ready` and test a real answer separately. A successful Discord connection does not verify the Responses API balance.

### Standalone deployment

The following template provisions a separate host. Do not deploy it over the shared production setup.

The EC2 template uses a Debian 12 x86-64 `t3.small` in Ireland with standard CPU credits, 16 GiB of encrypted gp3 storage, and one public IPv4 address. Use an existing public subnet whose route table sends `0.0.0.0/0` to an internet gateway. The security group allows outbound web traffic and has zero inbound rules. Use AWS Systems Manager Session Manager for administration. The existing AWS CLI profile is `wwm`.

Create two secrets in the same account and region as the instance. In the Secrets Manager console, choose **Other type of secret**, use the **Plaintext** tab to enter the raw value, and choose the AWS-managed `aws/secretsmanager` encryption key:

- `wwm/discord-bot/discord-token`
- `wwm/discord-bot/openai-api-key`

Copy the complete ARNs, including their generated suffixes. The instance role can retrieve those two secret values. The bootstrap writes the region and ARNs to the root-owned configuration file and the bot retrieves the values into memory on each startup.

From the repository root, find a current official Debian 12 amd64 AMI and validate the template:

```powershell
aws ec2 describe-images --profile wwm --region eu-west-1 --owners 136693071363 --filters 'Name=name,Values=debian-12-amd64-*' 'Name=state,Values=available' --query 'sort_by(Images,&CreationDate)[-1].{AMI:ImageId,Root:RootDeviceName}'
aws cloudformation validate-template --profile wwm --region eu-west-1 --template-body file://script/discord-bot/ec2.yml
```

After the monthly estimate is approved, use the AMI with the `/dev/xvda` root device, the VPC and public subnet IDs, and the two secret ARNs:

```powershell
aws cloudformation deploy --profile wwm --region eu-west-1 --stack-name wwm-discord-bot --template-file script/discord-bot/ec2.yml --capabilities CAPABILITY_IAM --parameter-overrides VpcId=VPC_ID PublicSubnetId=SUBNET_ID DebianAmiId=AMI_ID DiscordTokenSecretArn=DISCORD_SECRET_ARN OpenAIApiKeySecretArn=OPENAI_SECRET_ARN
aws cloudformation describe-stacks --profile wwm --region eu-west-1 --stack-name wwm-discord-bot --query 'Stacks[0].Outputs'
```

Open the instance’s Session Manager browser session and let cloud-init finish. Release only a reviewed full commit SHA containing the bot files. Run the repository’s `npm run verify` or use its successful GitHub CI run for that commit.

```sh
sudo cloud-init status --wait
git clone --no-checkout https://github.com/greydust/where-builds-meet.git wwm-bot-source
cd wwm-bot-source
git fetch origin main
sha=REVIEWED_FULL_COMMIT_SHA
git merge-base --is-ancestor "$sha" origin/main
git checkout --detach "$sha"
sudo bash script/discord-bot/release.sh prepare "$sha"
sudo bash script/discord-bot/release.sh deploy "$sha"
```

Cloud-init writes the secret ARNs to the environment file. To rotate either credential, update its value in Secrets Manager and run `sudo systemctl restart wwm-discord-bot`, then submit a test question with `/wbm`. The next startup loads the current version.

At 730 hours in Ireland, the baseline is USD 22.50 per month. That includes USD 16.64 for compute, USD 1.41 for gp3, USD 3.65 for IPv4, and USD 0.80 for two secrets. Secrets Manager requests, billable data transfer, taxes, and OpenAI usage are additional. Prices were checked on 2026-11-29.

## Release and rollback

For updates, fetch `main` and repeat the SHA check, detached checkout, and `deploy` command. The release script extracts files from that commit, verifies the pinned Node download, and installs npm dependencies from the lockfile. The bot reports readiness after connecting to Discord and registering the global `/wbm` command. A startup failure restores the last installed version. For a manual rollback, run `sudo bash script/discord-bot/release.sh rollback PREVIOUS_FULL_COMMIT_SHA`. Keep the previous release directory available until the new version is verified.

After each release, use `/wbm` in an installed server's test channel. Confirm that the processing indicator is private and the DM shows the question followed by the answer. Ask an unrelated question and check that the DM declines it. Inspect start and delivery events with `sudo journalctl -u wwm-discord-bot -n 50`.

The bot calls `POST /v1/responses` directly with `gpt-5.4-mini`. It first classifies whether the standalone message asks about a build. Missing tier, weapon, or encounter details can limit the answer without putting the question out of scope. The bot uses preset reports and source passages from one commit in the bare Git mirror. Code formats affix counts, slot locations, and recorded roll values, and returns reviewed affix reasons when available. A report can verify the order of skills in an authored rotation. A comparison of roll effects on DPS requires a controlled benchmark. For questions with several parts, the bot can keep verified reports and source passages while it investigates the rest. It can describe the particular comparison, condition, or preset needed for an unresolved part. Tool calls are bounded and use fixed Git operations. The model has no shell, arbitrary filesystem access, or deployment permissions. The API key stays in the bot process and the API requests use `store: false`.

Each question starts a new model conversation. The repository resolves path names against `data/path.json` and scopes build and rotation files to the paths named in the current question. Preset reports apply the requested gear tier or Solo Level. With neither supplied, an affix report uses a common available tier or the tier from the latest applicable saved benchmark. A fully relayed request that leaves the build open can pair builds whose IDs share the default preset's relayed variant suffix, such as Pure and Mixed Fully Relayed Min. Cross-path DPS reports list each path's rotation and settings separately.

The path lookup also matches named martial arts and weapon families against each path’s locked weapon pair, independent of order. When a family pair matches several paths, the bot asks the user to name the path or its weapons. Gear recommendations list the saved weapons, affixes, and attunements by slot, plus the preset’s set choices. They use the default preset and its latest authored gear tier when the question leaves both open. The list describes that preset, and a DPS ranking still requires comparable benchmark results. If the answer exceeds Discord’s message limit, the bot includes the complete text as an attachment in the same DM.

Open-ended best-build questions use the saved benchmark results. The bot compares eligible presets inside each matching rotation and settings group, reports the highest fully relayed result separately when it differs, and calls out missing eligible results. The requested tier, Solo Level, and gear constraints take precedence. Saved PvE runs can answer the PvE portion of a mixed-mode question. A PvP or Guild Wars recommendation needs evidence for that mode and weapon pairing. If the requested pair has no published preset, a tuning reply can show the attunements recorded for the separate supported setups. Gear-stat summaries report the recorded affixes on the selected preset. Effective character stats also depend on Solo Level and the rest of the setup.

Host updates, bot application releases, and GitHub Pages deployments have separate entry points. The bot release script does not publish the site. Its persistent SQLite queue and mirror live under `/var/lib/wwm-discord-bot`. Retain or back up that directory before replacing the host if pending jobs need to survive the move.

`script/discord-bot/preset-rationales.json` holds reviewed build reasoning and controlled gear swaps. The preset tool includes an entry when its build, rotation, gear tier, Solo Level and baseline DPS match a saved run. For a question solely about affix choices, the bot can send that explanation directly when it covers every requested affix. Recheck damage shares and single-roll results before updating an entry for a changed baseline.
