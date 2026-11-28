# Google Drive account and backups

The app uses Google Identity Services to request the Google Drive API's
`drive.appdata` scope. Drive supplies the account email displayed in Settings
and stores a private, app-specific backup in `appDataFolder`. The application
keeps the access token in page memory. Reloading the page ends the local
session. Signing out clears the app's session and leaves both copies intact.

## Configure a deployment

1. Enable the Google Drive API in a Google Cloud project.
2. Configure the OAuth consent screen and create a **Web application** OAuth client.
   Add the site origin to **Authorized JavaScript origins**. For GitHub Pages
   this is `https://greydust.github.io`. For local development the usual origin
   is `http://localhost:5173`. Register origins without URL paths.
3. Set the public OAuth client ID as the repository variable
   `VITE_GOOGLE_OAUTH_CLIENT_ID` for the Pages build. For local development,
   put `VITE_GOOGLE_OAUTH_CLIENT_ID=<client ID>` in `.env.local` and restart Vite.
   The client ID is public. Keep any client secret out of the browser build.
4. While the Google OAuth app is in testing, add the intended Google accounts
   as test users. Complete Google's publishing requirements before enabling
   access for the public.

See Google's [OAuth setup guide](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)
and [Drive app data guide](https://developers.google.com/workspace/drive/api/guides/appdata).
The rest of the site remains available without a client ID.

## Sync behavior

Sign-in checks both copies. In Settings, **Sync with Google Drive** checks
again and prompts for a new token if needed. Saves are explicit. The first
backup is created only after confirmation.

Drive saves the character directory, path associations, and each character's
equipment, builds, rotations, stat profiles, applied overrides, and custom
percentiles. The selected character, current path, display preferences, locale,
and Dev mode are browser preferences.

The same migration runs for browser data and older Drive backups. Shared
legacy inventory becomes one unlinked character named Default. Separate
inventories become characters named and linked to their regular paths. Legacy
builds keep their equipped gear, and rotations carry over to selected or
compatible paths. Migration also preserves existing stat presets for the
generated characters. Mixed receives a character when it owns legacy data.
Legacy gear, builds, and rotations without a destination go to Unassigned.

Identical entries with the same ID stay as one entry. Merge preserves
different versions of the same build, gear item, rotation, or character
profile as separate entries.
References to copied gear, builds, and rotations follow the saved version.
Each side retains its own values for conflicting settings, character names, and path associations.
To propagate deletions or resolve conflicting settings by replacing a whole
copy, choose the appropriate overwrite direction. Cancel leaves both copies
as they were. The comparison
shows the browser's most recent tracked write and Drive's file update time.
