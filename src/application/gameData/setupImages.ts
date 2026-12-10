import fireImage from "@/assets/divinecraft/fire.png?quality=85&format=webp"
import firepoisonImage from "@/assets/divinecraft/firepoison.png?quality=85&format=webp"
import firewaterImage from "@/assets/divinecraft/firewater.png?quality=85&format=webp"
import poisonfireImage from "@/assets/divinecraft/poisonfire.png?quality=85&format=webp"
import poisonwaterImage from "@/assets/divinecraft/poisonwater.png?quality=85&format=webp"
import waterfireImage from "@/assets/divinecraft/waterfire.png?quality=85&format=webp"
import waterpoisonImage from "@/assets/divinecraft/waterpoison.png?quality=85&format=webp"
import clarityScriptImage from "@/assets/script/clarity-script.png?quality=85&format=webp"
import clearfallScriptImage from "@/assets/script/clearfall-script.png?quality=85&format=webp"
import convergenceScriptImage from "@/assets/script/convergence-script.png?quality=85&format=webp"
import detachmentScriptImage from "@/assets/script/detachment-script.png?quality=85&format=webp"
import dustingScriptImage from "@/assets/script/dusting-script.png?quality=85&format=webp"
import honedBladeScriptImage from "@/assets/script/honed-blade-script.png?quality=85&format=webp"
import insightScriptImage from "@/assets/script/insight-script.png?quality=85&format=webp"
import opportunityScriptImage from "@/assets/script/opportunity-script.png?quality=85&format=webp"
import purewrathScriptImage from "@/assets/script/purewrath-script.png?quality=85&format=webp"
import revelryScriptImage from "@/assets/script/revelry-script.png?quality=85&format=webp"
import soullinkScriptImage from "@/assets/script/soullink-script.png?quality=85&format=webp"
import voidrotScriptImage from "@/assets/script/voidrot-script.png?quality=85&format=webp"
import voidskyScriptImage from "@/assets/script/voidsky-script.png?quality=85&format=webp"
import wavebornScriptImage from "@/assets/script/waveborn-script.png?quality=85&format=webp"
import wraithstrikeScriptImage from "@/assets/script/wraithstrike-script.png?quality=85&format=webp"

// Resolve data filenames through the build image pipeline without coupling game data to Vite.
export const scriptImages: Record<string, string> = {
  "waveborn-script.png": wavebornScriptImage,
  "clearfall-script.png": clearfallScriptImage,
  "voidsky-script.png": voidskyScriptImage,
  "soullink-script.png": soullinkScriptImage,
  "clarity-script.png": clarityScriptImage,
  "honed-blade-script.png": honedBladeScriptImage,
  "dusting-script.png": dustingScriptImage,
  "purewrath-script.png": purewrathScriptImage,

  "convergence-script.png": convergenceScriptImage,
  "detachment-script.png": detachmentScriptImage,
  "insight-script.png": insightScriptImage,
  "opportunity-script.png": opportunityScriptImage,
  "revelry-script.png": revelryScriptImage,
  "voidrot-script.png": voidrotScriptImage,
  "wraithstrike-script.png": wraithstrikeScriptImage,
}

export const divinecraftImages: Record<string, string> = {
  "fire.png": fireImage,
  "firepoison.png": firepoisonImage,
  "firewater.png": firewaterImage,
  "poisonfire.png": poisonfireImage,
  "poisonwater.png": poisonwaterImage,
  "waterfire.png": waterfireImage,
  "waterpoison.png": waterpoisonImage,
}
