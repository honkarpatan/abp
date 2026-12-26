# Android Builder Pro (ABP) — Deep Audit + Missing Features + Improvement Plan

Repo: `honkarpatan/abp` @ `b5f584f` ("Remove old files and folders", 2026-12-25, author Sou6900; repo-te **1 commit** — history squashed). Plugin: `acode.plugin.androidbuilder` v1.1.4, Acode `minVersionCode 290`, MIT, author "Dev. Sourav".
Method: pura repo clone kore source porechi (src ~57k LOC JS; `node_modules` ar `dist` baad). Tags: **[MEASURED]** code-e dekha, **[DERIVED]** code theke logic kore, **[VERIFY]** device/anya repo-te check lagbe, **[UNVERIFIED]** dekhi ni, **[TARGET]** suggestion.
**Dekhi ni:** Layout Preview Host APK + `Sou6900/XHLP_Engine` (host side), Acode app-er internals, real device test. Tai runtime behavior-er claim-e [VERIFY] ache.

---

## 1. Plugin ki kore (architecture map) [MEASURED]

| Area | Path (LOC) | Ki kore |
|---|---|---|
| Entry/wiring | `src/main.js`, `initPlugin.js`, `commands/` | Acode plugin init, Alpine/proot `$HOME/<plugin-id>` home, toolbar buttons (green ▶, yellow icon, blue Flutter), command palette |
| Env setup wizard | `setup/*` (758) | Alpine-e `apk add openjdk17`, Gradle 8.5, cmdline-tools, platform android-34 + build-tools 34.0.0, **aapt2 replace** (arm64) |
| Local (terminal) build | `generation/bundle/buildManager.js` (479), `keystoreManager.js` | shell script shared terminal-e type kore `gradle assembleX`, `build_log.txt` poll |
| **GitHub Actions build** | `generation/bundle/AndroidGithubBuild.js` (**2324**), `projectGithubConfig.js` | repo auto-create, incremental git-blob sync, workflow generate (AGP/Gradle/JDK detect), secrets (sealed-box encrypted), dispatch, poll, logs, artifact→real `.apk`, error classify |
| Flutter | `generation/flutter/*` (~3k) | `flutter create`, web-server preview (iframe :8080), device `flutter run`, GitHub Actions APK, history |
| XML preview (in-plugin) | `preview/*` (17k) | XML→HTML engine: parsers, resolvers (theme/style/dimen/color/string), solvers (Linear/Relative/Constraint incl. chains/flow/barrier/guideline/circular/ratio), drawables (shape/state-list/vector), blueprint overlay, **simulated Logcat**, sidebar inspector, MotionLayout parser |
| XML preview (external) | `preview/external/*` (1.8k) | WebSocket ↔ Layout Preview Host APK (`ws://127.0.0.1:38471`), aapt2-compiled resources push |
| Studios | `generation/icon` (1259), `splash` (813), `svg` (1095+) | launcher icon generator (mipmap + round + notification mono), Splash Screen API (v31 + legacy), SVG→VectorDrawable |
| Project tools | `generation/project/*`, `templates/*` (4.5k) | 13 template (Empty, Bottom Nav, Drawer, Tabbed, Scroll, Settings, Login, Map, Fullscreen, Compose-empty, Native C++, Flutter…), open/clone/configure |
| Feature Store | `features/*` (11.6k) | package injection (deps + permissions + snippets) — data heavy (`snippets.js` 3994, `registry.js` 2057, `data.js` 1962, `packages.js` 1715 lines) |
| Editor aids | `services/{completer,autoImport,formatter,snippets,keywords}` | keyword+snippet completion (Ace/CM6), static import map, clang-format wasm |

---

## 2. Ja bhalo ache (rakhar moto) [MEASURED]
- **GitHub CI flow mature:** incremental blob sync (sha diff), sensitive file exclusion (`*.jks`, `keystore.properties`, `.env`), encrypted secrets (sealed box), `permissions: contents: read`, `concurrency`, `timeout-minutes: 45`, workflow-conflict diff prompt (locked/regenerate), AGP→Gradle→JDK resolver, rate-limit retry, real Actions logs, per-project `.xhlp-github.json`.
- **XML engine depth:** ConstraintLayout solver (chains, barriers, flow, circular, ratio, bias) + blueprint overlay + inspector — mobile-e eta depth rare.
- Studios (icon/splash/SVG) — real value, competitor-der nei.
- Setup wizard + custom URL/paths (settings), error classifier.

---

## 3. Findings — severity wise

### 3.1 🔴 Correctness bugs (build)

**B1. Stale/old APK = "Build Success" (false success)** [MEASURED, high confidence]
`buildManager.js` script (line ~140–200): `sh ./gradlew … | tee` — pipeline exit status tee-r, gradle-er na; `set -e`/`pipefail` nei. Tarpor `find … -name "*.apk" | grep variant | head -n 1`; `FOUND` thakle `BUILD_SUCCESS`. Build-er age **purano output clean kora hoy na**.
→ Compile error hole-o jodi ager build-er `app-debug.apk` thake, UI "Done" dekhabe ar **purano APK deliver** korbe. User bhabe notun code chalachhe.
Fix §6.1.

**B2. Terminal build tool-version mismatch** [DERIVED, VERIFY on device]
Generated project: AGP **8.5.2** (`templates/commonFiles.js:20`), wrapper properties 8.7, kintu `gradlew` script/jar **generate hoy na** (grep: kothao nei). Terminal mode-e `./gradlew` na thakle system `gradle` = setup-er default **8.5** (`pathManager.js:111`). AGP 8.5 minimum Gradle **8.7** (AGP compatibility table) → "Minimum supported Gradle version is 8.7" error expected. (CI-te ঠিক kaj kore karon setup-gradle 8.7+/8.9.) README-ও terminal-e compileSdk>34 warn kore, mane terminal path secondary/weak.
→ Matrix inconsistent: local **8.5**, wrapper **8.7**, CI default **8.9**.

**B3. Build ta user-er visible shared terminal-e "type" kore chalano hoy** [MEASURED]
`writeShared()` = `terminal.write(id, "<cmd>\r")`. Script `echo <base64> | base64 -d > temp_build_script.sh` hishebe terminal-e type hoy, tarpor `sh script`. Terminal jodi onno command chalacche/prompt-e na thake, ba user type korche → command interleave/corrupt. Exit code pawa jay na; cancel = `^C` pathano.
Keystore generate (`keytool`) ar sign (`apksigner`)-o same pothe; success detect = **file exists poll** (error capture nei, timeout/attempts fail-e silent).

**B4. Log monitoring inefficient + fragile** [MEASURED]
Prottek 500 ms-e `readFile('utf-8')` **puro `build_log.txt`** (O(n²) boro log-e), `lastLength` string-length diff (multibyte-e wrong hote pare), progress = `completedTasks/40` fixed estimate, catch `{}` shob error swallow. `build_log.txt` **project root-e** likha hoy; GitHub sync-er `_shouldSkipPath` `.txt` skip kore na, tai ei log file **repo-te upload hoye jete pare** [MEASURED rule; run kore VERIFY].

**B5. Gradle flags** [MEASURED]
`--no-daemon` always (cold JVM har build, phone-e 40–120 s overhead); `org.gradle.jvmargs=-Xmx1536m` fixed (OOM on big project, wasteful on small); `-Dorg.gradle.native=false` ok; no `--offline`/`--build-cache`/`--configuration-cache` option; no Gradle cache size/clean UI.

**B6. GitHub workflow small gaps** [MEASURED]
- `android.injected.signing.*` Gradle properties (deprecated-ish path; AGP 9 e bhange jete pare) [VERIFY] — better: generate `signingConfigs` via init-script or `-P` read-in build.gradle.
- Lint/test/`mapping.txt` (R8) artifact nei; `retention-days: 14` hard-coded; one job (no matrix/flavors); `--no-daemon` fine in CI.
- Release keystore secrets repo-te upload — secure (sealed), but password settings-e plain (§3.2).

### 3.2 🔴 Security / supply-chain

| ID | Finding | Evidence | Risk |
|---|---|---|---|
| S1 | **Keystore/key password shell command line-e** (`-storepass`, `--ks-pass pass:`, `--key-pass pass:`) — shared terminal-e type hoy | `keystoreManager.js:47,109` | terminal scrollback-e **screen-e visible**, shell history, `ps` (proot) |
| S2 | `wget --no-check-certificate` diye Gradle/SDK/**aapt2** download, **checksum verify nei** | `setupScript.js:~93,~139,~220` | MITM → malicious toolchain run on user data |
| S3 | **aapt2 binary individual GitHub raw URL** (`Sou6900/aapt2---linux-arm64`) theke, verify chhara replace + `chmod +x` | `pathManager.js:134`, `setupScript.js:220` | repo/account compromise = RCE on every user build (all projects) |
| S4 | GitHub token plain Acode settings/localStorage-e | `settings.js:30,182` | Acode ba onno plugin padhte pare; scope `repo+workflow` bhoyonkor |
| S5 | `.devServer/server.key` (**private key**) + `server.crt` repo-te committed | `git ls-files` | dev-only hole-o rotate/remove; scanners flag kore |
| S6 | External preview WS: default **token `''`**, `ws://127.0.0.1:38471` | `settings.js:26-27`, `protocol.js` | browser/onno app localhost WS-e connect kore XML/resource push/read korte pare (host-side Origin/token check [UNVERIFIED]) |
| S7 | `node_modules` (11,332 file, 171 MB) + `dist.zip` (8.6 MB) + `dist/` committed | `git ls-files` | repo bloat, supply-chain noise; build artifact repo-te na rekhe Releases/CI theke publish kora bhalo |
| S8 | Build script `JAVA_TOOL_OPTIONS`/path interpolate without quoting for some vars; user-controlled project path shell-e | `buildManager.js` | path-e `"`/`$`/backtick thakle break/injection (low, local) |

### 3.3 🟠 Preview engine gaps (in-plugin HTML engine) [MEASURED]

**P-root: unknown tag → blank `View`** (`ViewFactory.create` → `registry.get('View')`, sudhu LogManager warn). `ViewFactory`-te 69-ta `register()` (≈36-ta distinct renderer + package-name alias). **Nicher gula ekhon blank/empty box hoy** (practical app-e sobcheye beshi use hoy):

| Category | Missing (renders as blank `View`) |
|---|---|
| AppCompat/Material wrappers | `AppCompatTextView/Button/ImageView/EditText/RadioButton…`, `MaterialButton`, `MaterialCheckBox`, `MaterialRadioButton`, `MaterialDivider` |
| Input | `TextInputLayout` + `TextInputEditText` (+ hint/helper/end-icon), `AutoCompleteTextView`, `Spinner`, `RadioButton/RadioGroup`, `ToggleButton`, `RatingBar`, `Slider`, `SearchView`, `NumberPicker/DatePicker/TimePicker`, `CheckedTextView` |
| Navigation | `TabLayout`, `ViewPager/ViewPager2`, `BottomNavigationView` (+`menu`), `BottomAppBar`, `NavHostFragment/<fragment>/FragmentContainerView` |
| Display | `Chip/ChipGroup`, `ProgressIndicator`, `ImageButton`, `ShapeableImageView`, `WebView`, `VideoView`, `TextClock/Chronometer`, `CalendarView` |
| Containers | `TableLayout/TableRow`, `SwipeRefreshLayout`, `ListView/GridView`, `ViewStub`, `MaterialCardView` ✅ (mapped to CardView), `<merge>` [VERIFY], `<layout>` (data binding) |
Fallback behavior: unknown **container** hole children render hobe kina [VERIFY] — layout-er pura subtree hariye jete pare.

Aro gap:
- **`tools:` attribute coverage** (listitem ✅, itemCount ✅; `tools:text/src/background/visibility/showIn` etc. [VERIFY]).
- **Compose preview nei** (template `compose_empty` ache, `@Preview` renderer nei) — 2026-e new Android UI-r boro ongsho Compose.
- Data binding `@{}`, `<include>` ✅ (ProjectContext), theme/day-night toggle ✅, RTL ✅, locale/font-scale/density variants ❌ [VERIFY], multi-device compare ❌, **edit-in-preview/drag-drop** ❌ (README "upcoming").
- **Logcat in preview = simulated** (`LogManager` Zygote/ActivityThread fake logs) — real device logcat noy; user bhul bujhte pare. UI label "Preview log" bola uchit.
- Accuracy: HTML/CSS engine Material theming (shape/elevation/ripple/state), font metrics approximations → "Real inflation" ekmatro external host-e.

### 3.4 🟠 Missing capabilities (feature gap) — ki nei

**A. Run loop (sobcheye boro gap)**
1. **Install & launch APK** — nei. (`PackageInstaller`/`ACTION_VIEW` intent grep-e 0.) Build shesh hole shudhu "Download to Downloads"; user file manager theke install kore, app khule dekhe. **Build → Install → Launch** one-tap lagbe — verified route section 7-e.
2. **Real logcat** (own app filter, level, search, crash stack → click-to-source) — nei.
3. **Crash/ANR report + deobfuscated stack** (mapping.txt) — nei.
4. **Debugger** (breakpoints) — nei (hard on-device; at least "Debug build + logcat + stacktrace linkify").
5. Background build survival: Android Acode-ke kill korle build mare; **foreground service/wakelock/notification** nei (grep 0).

**B. Build UX**
6. **Problems panel** (Gradle/javac/kotlinc errors parse → file:line:col → editor-e jump + squiggle) — nei, raw log-i.
7. Build variant/flavor/module selector (debug/release only; `app` module assumed) — nei. Multi-module, product flavors, `buildTypes` UI nei.
8. **Gradle sync/dependency tools:** version catalog (`libs.versions.toml`), **KTS** (`build.gradle.kts`) edit support (FeatureManager only regex-injects `dependencies {` in Groovy [MEASURED `FeatureManager.js:524`]), dependency update checker, conflict/duplicate class resolver.
9. Local build history (only Flutter-GitHub has history), build-time stats, size diff, artifact manager.
10. Incremental/fast path: **Gradle daemon option**, build cache, offline mode, cache cleaner, "Gradle-less quick build" (§5).
11. Tests: unit tests runner, lint, `./gradlew check` UI; CI-te lint/test nei.
12. Release pipeline: versionCode auto-increment, bundletool (`.aab`→`.apks` local test), **Play upload** (service-account), signing key backup/restore + fingerprint (SHA-1/256) display.
13. APK/AAB **analyzer** (size per resource/dex, method count, permissions diff).

**C. Code intelligence**
14. No Java/Kotlin/Dart **LSP/semantic**: completion = keywords + hardcoded snippet/import list (`keywords.js` 33 lines, `autoImport.js` static map); no go-to-definition, find-usages, rename, diagnostics, Android SDK/androidx class index, **R.id/`@+id` resource completion**, XML attribute completion with docs [VERIFY completer xml depth], string-resource extract/ missing-resource lint.
15. Formatter = **clang-format only** — Java/JS-style; Kotlin/Dart/XML formatter nei [VERIFY by extension].
16. Layout↔code link: `findViewById`/ViewBinding generate, "navigate to layout from setContentView", **Resource manager** (strings/colors/dimens/translations editor, unused resources).

**D. Assets/design**
17. Icon studio: **PNG mipmap** only — **adaptive icon XML (foreground/background layers) + monochrome (themed icons, Android 13)** nei [MEASURED: mipmap png / round / notification mono]; Play Store 512 export, dark/tinted variants nei.
18. Vector: SVG→VectorDrawable ✅; Lottie/animated vector, 9-patch, image optimization (WebP convert, shrink) nei.
19. Theme builder (Material3 color scheme/dynamic color, dark theme) nei.

**E. Templates/project**
20. Templates Groovy + AGP 8.5.2 pinned; **Kotlin DSL / version catalog / Compose-material3-nav / Room+Hilt/ MVVM / Firebase-ready / Kotlin-Multiplatform / Wear/TV** templates nei; "AGP/SDK upgrade assistant" nei.
21. Git integration inside plugin (they rely on Acode/terminal), project `.gitignore` template check [VERIFY].

**F. Platform/Flutter**
22. Flutter: hot reload/restart UI ✅? (web-server preview; hot reload key forwarding [VERIFY]); `flutter analyze/test/pub add` UI, DevTools, Dart LSP — nei; icon/splash studio Flutter-e use hoy kina [VERIFY].
23. React Native/Capacitor/Kotlin-Compose-Multiplatform support nei (scope decision).

**G. Product/ops**
24. **Zero automated tests** (no test files), no CI for plugin itself, no TypeScript, no changelog file; telemetry nei (privacy plus) kintu **crash reporting opt-in** nei → field bug visibility nei (terser `drop_console` + `console.error` strip kore → production-e error log-i hoy na).
25. Localization (UI strings) nei [VERIFY], a11y (touch target, TalkBack label) [VERIFY].

### 3.5 🟡 Code health [MEASURED]
- Boro file: `snippets.js` 3994, `styles.js` 3650 (JS-in-CSS), `AndroidGithubBuild.js` 2324 (UI + GitHub client + workflow + secrets sob ek-e), `registry.js` 2057, `data.js` 1962 — data/JSON ar module-e bhagano uchit (lazy-load → startup/size kome).
- Globals: `window.ACODE_DIR/ANDRO_HOME/…`, `window.toast` — testability kom.
- Shell script **JS template string**-e (indent/quote bug-prone, no shellcheck) → `.sh` asset + parameter pass.
- `catch (_) {}`/`catch(e) {}` onek jaygay silent.
- Build config: `webpack`-e `afterDone` exec `pack-zip` (every build), `package.json` name `acode-plugin-modded`, repo URL `Acode_Template`; deps `live-server`, `ip` (dev-only) `dependencies`-e; `html2canvas` use [VERIFY].
- `bundle/1.1.7v` folder vs `plugin.json` 1.1.4 — version/dev artifact confusion.

---

## 4. Improvement roadmap [TARGET]

### P0 — Trust & correctness (ekhoni, chhoto/medium)
1. **Fix B1 stale APK**: clean outputs + `pipefail`/`PIPESTATUS` + structured exit marker (§6.1).
2. **Toolchain matrix single source**: one table `{agp → minGradle → minJdk → buildTools}`; local setup install Gradle per project (wrapper) — **generate `gradlew` + `gradle-wrapper.jar`** (jar ~60 KB, bundle or download with SHA-256) so terminal build uses wrapper 8.7; CI + local same.
3. **Download integrity**: remove `--no-check-certificate`; pin **SHA-256** for cmdline-tools, Gradle (published checksums), **aapt2** (host in release assets with checksum + signature, not raw branch URL); fail-closed.
4. **Secrets**: keystore passwords via **env/stdin/file(600)**, never command line/terminal; GitHub token → Acode secure storage if available else at least not in settings export; token-scope check ("repo+workflow only"; recommend fine-grained PAT).
5. Remove `.devServer/server.key`, `node_modules`, `dist*` from git; `.gitignore`; publish via Releases.
6. External preview: **mandatory pairing token** (random, shown in host app) + host `Origin`/loopback check; bind 127.0.0.1 only.
7. Un-silence errors: `LogManager`-like structured logger kept in production (ring buffer + "Copy diagnostics") instead of `drop_console`.

### P1 — Build → Install → Run loop
1. Build runner: **run build in dedicated hidden terminal/Executor session** (not user's shared terminal), real stdout stream + exit code; cancel = process kill; remove file-poll.
2. **Install + Launch**: section 7-er tiered `InstallDriver` (ADB-loopback driver + handoff fallback + explicit `system.launchApp`).
3. **Problems parser**: javac/kotlinc/aapt2/gradle patterns → problem list → tap to jump (+ editor markers via Acode API).
4. **Real Logcat**: via `logcat` in proot/Android shell (permission `READ_LOGS` for own app only via same-UID? [VERIFY]) or Shizuku/adb-wifi; filter by package; crash stack linkify.
5. Foreground **build service** + completion notification; keep-awake during build; resume monitoring after app restart.
6. Variant/module selector, flavors, `--offline`, daemon option, memory auto-tune from device RAM.
7. Build history (local + CI) with size/time, re-download last good, compare.

### P2 — Preview completeness
1. **Widget coverage sprint** (priority order by real-world frequency): AppCompat* aliases (trivial map), MaterialButton, ImageButton, RadioGroup/RadioButton, Spinner, TextInputLayout(+EditText), TabLayout, BottomNavigationView(+menu), ViewPager2, Chip/ChipGroup, TableLayout, SwipeRefreshLayout, ListView, Slider, RatingBar, WebView placeholder, SearchView, FragmentContainerView (tools:layout). Unknown tag → **visible "Unsupported: <tag>" placeholder box** (not blank) + keep children rendering.
2. Variants: night/locale/RTL/font-scale/device-pack, multi-preview side-by-side.
3. `tools:` full support, `<merge>`, ViewStub, data-binding stub.
4. **Compose Preview** (phased): (a) static `@Preview` function → simple DSL interpreter subset (Column/Row/Box/Text/Button/Modifier basics) — feasible for MVP, (b) real via host APK + Compose compiler (heavy).
5. Label simulated logcat honestly; link to real logcat (P1).
6. Edit-in-preview (select → inspector → write back attrs), drag-drop palette.

### P3 — Intelligence & tooling
1. **Language server** hook: Kotlin (`kotlin-language-server`, heavy) / Java (`jdtls`) via proot is heavy on phone → phased: (a) **tree-sitter** index (symbols, imports, outline, go-to-def in-project), (b) Android SDK class index (android.jar via `javap`-like indexer → completion/auto-import accurate), (c) resource index (`R.id/layout/string` completion + missing-resource diagnostics), (d) optional LSP.
2. Formatters: ktlint/ktfmt wasm?, dart format (via SDK), XML pretty-print.
3. Gradle tooling: KTS-aware editing, version catalog, **dependency add/search (Maven Central search API)**, update checker, "Sync" button with error parse.
4. Resource manager (strings/translations/colors/dimens), unused-resource finder, extract-string/color quick-fix.
5. Icon: **adaptive + monochrome**, Play 512, dark variant; theme builder (Material3).
6. Templates: KTS + version catalog + Compose Material3 nav + Room/Hilt MVVM; **AGP/SDK upgrade assistant**.
7. Lint, unit-test runner UI, R8 mapping/crash deobfuscate, APK analyzer.

### P4 — Strategic
**Gradle-less fast builder (AIDE-style)** — see §5. Release/Play upload, bundletool local test.

### Hygiene (parallel)
Split `AndroidGithubBuild.js` (UI / GitHub API client / workflow generator / secrets / sync), lazy-load Feature Store data (JSON chunks), `.sh` assets + shellcheck, tests (parsers/solvers/workflow generator/classifyBuildError fixtures), CHANGELOG, TypeScript-or-JSDoc types, plugin CI.

---

## 5. Strategic idea — Gradle-less incremental builder [TARGET, effort high]
Phone-e Gradle = 1–5 min, 1–2 GB RAM. Alternative pipeline for **simple projects** (no annotation processors/complex plugins): `aapt2 compile/link` → `kotlinc`/`ecj`(Java) or `javac` → `d8` → `zipalign` → `apksigner`, **only changed files** (incremental), dependencies resolved from Maven (`.aar/.jar` + POM resolver, cached). Result: 5–20 s rebuild. Fallback: full Gradle for complex projects. Risks: kotlinc heavy (JVM), AGP features (databinding/ksp/hilt) unsupported, resolver complexity; AAPT2 arm64 reliability. **Spike:** build Empty Activity Java with aapt2+ecj+d8+apksigner in proot, measure. (ABP already has apksigner/aapt2/keytool wiring.)

---

## 6. Concrete fixes (patch sketches)

### 6.1 Build script — correct success/failure (replaces script block in `buildManager.js`)
```sh
#!/bin/sh
set -u
LOG_FILE="$1"; PROJECT="$2"; TASK="$3"; VARIANT="$4"; FORMAT="$5"   # pass as args, no JS interpolation
: > "$LOG_FILE"
cd "$PROJECT" || { echo "XHLP_STATUS=FAILED reason=cd" >> "$LOG_FILE"; exit 2; }

# 1) remove stale outputs so a failed build can never surface an old artifact
rm -rf ./app/build/outputs/apk ./app/build/outputs/bundle ./build/outputs 2>/dev/null

# 2) real exit code of gradle (not tee)
START=$(date +%s)
if [ -f ./gradlew ]; then CMD="sh ./gradlew"; else CMD="gradle"; fi
$CMD "$TASK" --stacktrace > "$LOG_FILE.raw" 2>&1; RC=$?        # stream: tail -f in plugin or tee to FIFO
cat "$LOG_FILE.raw" >> "$LOG_FILE"

# 3) newest artifact created AFTER START only
if [ "$FORMAT" = "aab" ]; then PAT='*.aab'; else PAT='*.apk'; fi
FOUND=$(find . -type f -name "$PAT" ! -name '*unaligned*' -newermt "@$START" 2>/dev/null | grep "$VARIANT" | head -n 1)

if [ "$RC" -eq 0 ] && [ -n "$FOUND" ]; then
  echo "XHLP_RESULT status=SUCCESS rc=$RC path=$(pwd)/${FOUND#./}" >> "$LOG_FILE"
else
  echo "XHLP_RESULT status=FAILED rc=$RC path=" >> "$LOG_FILE"
fi
```
(+ plugin: parse `XHLP_RESULT`, args via file not string interpolation; `-newermt` BusyBox availability [VERIFY] → alternative: compare mtime via `stat -c %Y`.)

### 6.2 Download integrity (setup)
```sh
fetch() { # url dest sha256
  wget -q "$1" -O "$2" || return 1
  echo "$3  $2" | sha256sum -c - >/dev/null 2>&1 || { echo "checksum mismatch: $2"; rm -f "$2"; return 1; }
}
```
(checksums table in plugin, updated per release; Gradle publishes `.sha256`; aapt2 from signed GitHub release asset.)

### 6.3 Unknown widget fallback
```js
// ViewFactory.create
if (!renderer) {
  const base = this.registry.get('View');
  return this._unsupported(tagName, base);   // renders dashed box "⚠ <MaterialButton> unsupported" and still lays out children
}
```
+ alias map: `AppCompat*`, `Material*` → base widgets (one-line registers).

---

## 7. Install + Launch — Acode current app/API ke diye verify [MEASURED]
Source: `Acode-Foundation/Acode` @ `cc673b7` (2026-12-25), app **v1.13.11 (versionCode 1033)**, `minSdk 26`, `targetSdk 37`. Plugin `minVersionCode 290` — tai API gate koro (`typeof system.launchAppWithFile === 'function'` etc.).

### 7.1 Acode ja deye (plugin theke `system.*` / `Executor`)
| API | Ki kore | Source |
|---|---|---|
| `system.fileAction(uri, name, action, mime)` | `file://` → FileProvider `content://` (paths: ext storage, files, cache) ; VIEW/EDIT = **chooser** , SEND = share sheet | `System.java` `fileAction` + `res/xml/file_provider.xml` |
| `system.launchApp(pkg, className, extras)` | **explicit component** `ACTION_MAIN`+LAUNCHER, `NEW_TASK`; `className` **mandatory** | `System.java` `launchApp` |
| `system.launchAppWithFile({app,className,fileUri,mimeType,action,flags,extras,newTask})` | generic intent builder; `action` string normalise hoy (`"VIEW"` → `android.intent.action.VIEW`) | `src/native/system.ts`, `launchAppWithFileArgs.ts` |
| `system.hasPermission / requestPermission` | runtime permission check | `ensurePermission.js` |
| `Executor.execute(cmd)` / `execute(cmd, true)` | `false` = Android shell (app UID), `true` = Alpine proot; `Executor.start/write/stop` streaming | `src/test/exec.tests.js`, `fileSystem/alpine.js` |

### 7.2 Blocker-gulo
1. **`AndroidManifest.xml`-e `REQUEST_INSTALL_PACKAGES` nei** (permissions: WAKE_LOCK, FOREGROUND_SERVICE*, POST_NOTIFICATIONS, storage, VIBRATE, INTERNET, ACCESS_NETWORK_STATE, ACCESS_LOCAL_NETWORK). Android 8+ e installer shei app-er request reject kore jar manifest-e eta nei [DERIVED from AOSP behaviour, **VERIFY on device**]. Plugin manifest-e permission add korte pare na → **Acode theke direct APK install intent kaj korbe na** (silent `pm install`-o na).
2. **`<queries>` shudhu CustomTabs** — Android 11+ package visibility: "package name diye resolve" / installed-check unreliable [DERIVED]. Tai launch-e **explicit `pkg + className`** lagbe, ar "installed ki na" PackageManager diye jacha jabe na.
3. `Executor.execute(cmd)` (Android shell) e `pm install` app UID-te permission pabe na; `am start` kaj korte pare kintu OEM/Android-version-e flaky [VERIFY] — er upor depend korba na.

### 7.3 Route-gulo (tulona)
| Route | Install | Launch | Logcat bonus | Setup | Bug-risk | Rakhbo? |
|---|---|---|---|---|---|---|
| **A. Handoff** — `fileAction(VIEW, apk mime)` / `launchAppWithFile` | ⚠️ chooser-er je app er permission ache (file manager) shei pare; Acode nijei na | ✅ `launchApp(pkg, activity)` | ❌ | zero | medium (handler-dependent) | **Fallback** |
| **B. ADB-loopback (Wireless debugging)** — Alpine `adb pair/connect 127.0.0.1:<port>`, `adb install -r`, `adb shell am start -n`, `adb logcat` | ✅ real | ✅ real | ✅ **real logcat** (P1.4 solve) | Android 11+, Developer options → Wireless debugging on + one-time pairing; Alpine `android-tools` aarch64 [VERIFY apk] | medium (port change, Wi-Fi dependency [VERIFY]) | **Primary (best)** |
| C. Acode core change (`REQUEST_INSTALL_PACKAGES` + native `install-apk`) | ✅ best UX | ✅ | ❌ | Acode release lagbe | low | Upstream PR/feature-request, depend korba na (Play policy restricted permission) |
| D. Shizuku/root `pm install` | ✅ | ✅ | ✅ | power-user only | medium | Optional later |

### 7.4 Recommendation (best + easy + kom bug)
**Possible? — Launch: ha. Install: Acode-er current API diye direct na; ADB-loopback diye ha; handoff diye partial.** Tai ek `InstallDriver` interface, 3 implementation, runtime-e auto-select:
1. `AdbDriver` (primary): `adb devices` e loopback device paile → `adb install -r -d <apk>` → exit code/`Success` parse → `adb shell am start -n <pkg>/<activity>` → `adb shell pidof`/logcat attach. Na paile pairing wizard (step-by-step, port field, copy-paste code) dekhao.
2. `HandoffDriver` (fallback, **MVP first — 1-2 din**): `system.launchAppWithFile({fileUri, mimeType:'application/vnd.android.package-archive', action:'VIEW'})`; fail hole `fileAction(...,'SEND')`; toast "Install shesh hole Open e tap koro" + **Launch** button → `system.launchApp(pkg, activity)`.
3. `ShareDriver`: shudhu Download-e save (ekhon-er behaviour).

**Launch details**
- `pkg` ar `launchable-activity` build-er pore `aapt2 dump badging app.apk` (aapt2 ABP setup-i install kore) theke parse; fallback: merged `AndroidManifest.xml` (`app/build/intermediates/merged_manifests/**`).
- Package-visibility-r karone `launchApp(pkg, 'full.ClassName')` **explicit** use koro; fail error = "install hoy ni / activity nai" hishebe dekhao ([VERIFY] explicit start w/o `<queries>` on Android 14+ device).
- Debug build-er `applicationIdSuffix` mind rakho (pkg = applicationId + suffix).

**Edge cases (test matrix)**: signature mismatch (`INSTALL_FAILED_UPDATE_INCOMPATIBLE` → uninstall prompt), `versionCode` downgrade (`-d`), storage permission, ADB offline/port stale (re-discover via `adb mdns services`), Android 10 e wireless-debug nai (→ Handoff), proot-e adb server start/kill cleanup.

**Verify checklist (device-e, implement-er aage)**: (1) Alpine `apk add android-tools` aarch64 available? (2) `adb pair/connect 127.0.0.1` proot theke reachable? (3) VIEW apk intent chooser-e kon handler install korte pare, Acode theke source hishebe reject hoy ki na? (4) explicit `launchApp` for just-installed app.

---

## 8. Open decisions
1. Terminal build rakhbe (fix kore), naki CI-first + Gradle-less builder-e invest?
2. Install+Launch: section 7.4 tiered driver (ADB-loopback primary + Handoff fallback) — approve? Pairing wizard UX scope?
3. Compose preview scope: MVP subset interpreter, naki skip?
4. Preview host APK-er security (token pairing) — host repo-te implement tomar kache ache?
5. Intelligence: tree-sitter index (light) age, LSP pore?

---

## 9. Prompt for implementing AI — P0 (copy-paste)
```
Repo: honkarpatan/abp (Acode plugin "Android Builder Pro"). Read ABP_AUDIT_AND_IMPROVEMENT_PLAN.md. Verify each [VERIFY] in code before changing. Do P0 only, small commits, no feature removal, keep settings keys compatible.

1) buildManager.js: replace the inline shell script with an args-based script that (a) deletes stale build/outputs before build, (b) captures gradle's real exit code (no pipe-to-tee status loss), (c) only accepts artifacts newer than build start, (d) prints one 'XHLP_RESULT status=… rc=… path=…' line; update monitorBuild to parse it. Failed gradle must never show success.
2) Toolchain: add a single AGP→minGradle→minJDK→buildTools table; generate gradlew + gradle/wrapper/gradle-wrapper.jar (SHA-256 verified) in new projects; local setup must not install a Gradle older than the project's AGP needs.
3) setupScript.js: remove --no-check-certificate; verify SHA-256 for cmdline-tools, Gradle, aapt2 (fail closed). Move aapt2 to a pinned release asset URL.
4) keystoreManager.js: never put passwords on the terminal command line (use env vars/stdin/0600 temp file, delete after); stop echoing them in the terminal.
5) Repo hygiene: remove .devServer/server.key|crt, node_modules, dist.zip, dist/ from git; fix .gitignore; do NOT rewrite history unless asked (list what should be rotated).
6) preview/external: require a non-empty pairing token; refuse connect without it; document host-side Origin/loopback check.
7) Keep production logging (ring buffer + 'Copy diagnostics') instead of stripping all console.* with terser.
Report which [VERIFY] items disagreed with the plan.
```


## 10. Prompt for implementing AI — Install + Launch (copy-paste)
```
Repo: honkarpatan/abp. Read section 7 of ABP_AUDIT_AND_IMPROVEMENT_PLAN.md. Implement src/run/installDriver.js with HandoffDriver first (system.launchAppWithFile VIEW apk -> fallback fileAction SEND; Launch via system.launchApp(pkg, activity) with pkg/activity parsed from `aapt2 dump badging`). Gate on typeof system.launchAppWithFile. Then AdbDriver behind the same interface (verify the 4 device checks first; if any fails, keep Handoff only and report). No silent failures: surface exact error strings. Small commits.
```
