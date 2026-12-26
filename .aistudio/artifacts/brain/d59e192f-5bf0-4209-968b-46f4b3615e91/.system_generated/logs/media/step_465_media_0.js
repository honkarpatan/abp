import agpTable from './agpCompatibility.json';

export function compareSemver(a, b) {
  const pa = String(a || '0').replace(/[^0-9.]/g, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0').replace(/[^0-9.]/g, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function lookupAgpCompatibility(agpVersion) {
  if (!agpVersion) {
    return { minGradle: '8.9', minJdk: '17', matchedKey: null };
  }
  const m = String(agpVersion).trim().match(/^(\d+)\.(\d+)/);
  if (!m) {
    return { minGradle: '8.9', minJdk: '17', matchedKey: null };
  }
  const major = parseInt(m[1], 10);
  const minor = parseInt(m[2], 10);
  const key = `${major}.${minor}`;
  if (agpTable[key]) {
    return { ...agpTable[key], matchedKey: key };
  }
  if (major >= 9) {
    return { minGradle: '9.0.0', minJdk: '17', matchedKey: key };
  }
  if (major === 8) {
    return { minGradle: '8.13', minJdk: '17', matchedKey: key };
  }
  if (major <= 7) {
    return { minGradle: '7.5', minJdk: '11', matchedKey: key };
  }
  return { minGradle: '8.9', minJdk: '17', matchedKey: null };
}

async function readTextIfExists(fsApi, url) {
  try {
    const f = fsApi(url);
    if (f && typeof f.exists === 'function' && (await f.exists())) {
      const data = await f.readFile('utf-8');
      return typeof data === 'string' ? data : new TextDecoder().decode(data);
    }
  } catch (_) {}
  return null;
}

async function existsSafe(fsApi, url) {
  try {
    const f = fsApi(url);
    return !!(f && typeof f.exists === 'function' && (await f.exists()));
  } catch (_) {
    return false;
  }
}

/**
 * Accurately resolve the Gradle project root from any file inside the project.
 * Walks upward looking for settings.gradle(.kts), gradle/wrapper, or root build.gradle(.kts)
 * so both single-module roots (MyApp/src/main/...) and custom modules (MyApp/mobile/src/main/...) work.
 */
export async function resolveAndroidProjectRoot(fsApi, currentFileUrl) {
  const url = String(currentFileUrl || '').replace(/\/+$/, '');
  if (!url) return null;

  // Determine start directory
  let dir = url;
  if (!dir.endsWith('/') && /\.[A-Za-z0-9_]+$/.test(dir.split('/').pop() || '')) {
    dir = dir.substring(0, dir.lastIndexOf('/'));
  }

  // Walk upward up to 10 segments checking for Gradle root markers
  let cur = dir;
  let fallbackSingleRoot = null;
  for (let i = 0; i < 10 && cur && !/^file:\/\/\/?$/.test(cur) && !/^content:\/\/[^/]+$/.test(cur); i++) {
    if (
      (await existsSafe(fsApi, `${cur}/settings.gradle`)) ||
      (await existsSafe(fsApi, `${cur}/settings.gradle.kts`)) ||
      (await existsSafe(fsApi, `${cur}/gradle/libs.versions.toml`)) ||
      (await existsSafe(fsApi, `${cur}/gradle/wrapper/gradle-wrapper.properties`))
    ) {
      return cur;
    }
    if (!fallbackSingleRoot && ((await existsSafe(fsApi, `${cur}/build.gradle`)) || (await existsSafe(fsApi, `${cur}/build.gradle.kts`)))) {
      // Check if parent has settings.gradle; keep walking, remember this as fallback
      fallbackSingleRoot = cur;
    }
    const parent = cur.substring(0, cur.lastIndexOf('/'));
    if (!parent || parent === cur) break;
    cur = parent;
  }

  if (fallbackSingleRoot) return fallbackSingleRoot;

  // Heuristic fallback when fs checks aren't available
  let idx = url.indexOf('/app/src/main/');
  if (idx !== -1) return url.substring(0, idx);
  idx = url.indexOf('/src/main/');
  if (idx !== -1) return url.substring(0, idx);
  if (url.endsWith('/gradle.properties')) return url.replace(/\/gradle\.properties$/, '');
  const m = url.match(/^(.*\/app)\//);
  if (m) return m[1].replace(/\/app$/, '');
  return null;
}

/**
 * Detect Android application module name(s) from settings.gradle(.kts) + build.gradle(.kts).
 * Falls back to 'app' if present, or '.' if single-module root.
 */
export async function detectApplicationModule(fsApi, projectRootUrl) {
  const root = String(projectRootUrl || '').replace(/\/+$/, '');
  const candidates = [];

  for (const sf of ['settings.gradle', 'settings.gradle.kts']) {
    const text = await readTextIfExists(fsApi, `${root}/${sf}`);
    if (!text) continue;
    const includeMatches = text.matchAll(/include\s*\(?\s*([^)\n;]+)/g);
    for (const m of includeMatches) {
      const raw = m[1];
      const mods = raw.matchAll(/['"]:([^'"]+)['"]/g);
      for (const mm of mods) {
        const modPath = mm[1].replace(/:/g, '/').replace(/^\/+/, '');
        if (modPath && !candidates.includes(modPath)) candidates.push(modPath);
      }
    }
    if (candidates.length) break;
  }

  if (!candidates.includes('app')) candidates.unshift('app');

  for (const mod of candidates) {
    for (const gf of [`${mod}/build.gradle`, `${mod}/build.gradle.kts`]) {
      const text = await readTextIfExists(fsApi, `${root}/${gf}`);
      if (!text) continue;
      if (/com\.android\.application|android\.application|androidApplication/i.test(text)) {
        return { moduleName: mod, gradleRel: gf, gradleUrl: `${root}/${gf}`, gradleText: text };
      }
    }
  }

  // Fallback: check root build.gradle(.kts) for single-module projects
  for (const gf of ['build.gradle', 'build.gradle.kts']) {
    const text = await readTextIfExists(fsApi, `${root}/${gf}`);
    if (text && /com\.android\.application/i.test(text) && !/apply\s+false/i.test(text)) {
      return { moduleName: '.', gradleRel: gf, gradleUrl: `${root}/${gf}`, gradleText: text };
    }
  }

  // Final fallback: app/build.gradle(.kts)
  for (const gf of ['app/build.gradle', 'app/build.gradle.kts']) {
    const text = await readTextIfExists(fsApi, `${root}/${gf}`);
    if (text) {
      return { moduleName: 'app', gradleRel: gf, gradleUrl: `${root}/${gf}`, gradleText: text };
    }
  }

  return { moduleName: 'app', gradleRel: null, gradleUrl: null, gradleText: null };
}

/**
 * Parse AGP version from libs.versions.toml, root build.gradle(.kts), or module build.gradle(.kts).
 */
export async function detectAgpVersion(fsApi, projectRootUrl, extraTexts = []) {
  const root = String(projectRootUrl || '').replace(/\/+$/, '');

  // 1) Version catalog: gradle/libs.versions.toml
  const toml = await readTextIfExists(fsApi, `${root}/gradle/libs.versions.toml`);
  if (toml) {
    // Check explicit plugin entry: com.android.application = { id = "com.android.application", version.ref = "agp" }
    const pluginRefMatch = toml.match(/com\.android\.application["']?\s*,\s*version\.ref\s*=\s*["']([^"']+)["']/);
    if (pluginRefMatch) {
      const refKey = pluginRefMatch[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const vMatch = toml.match(new RegExp(`^\\s*${refKey}\\s*=\\s*["']([0-9]+\\.[0-9]+[^"']*)["']`, 'm'));
      if (vMatch) return vMatch[1];
    }
    const directPluginMatch = toml.match(/com\.android\.application["']?\s*,\s*version\s*=\s*["']([0-9]+\.[0-9]+[^"']*)["']/);
    if (directPluginMatch) return directPluginMatch[1];
    const agpKeyMatch = toml.match(/^\s*(?:agp|androidGradlePlugin|android-gradle-plugin)\s*=\s*["']([0-9]+\.[0-9]+[^"']*)["']/m);
    if (agpKeyMatch) return agpKeyMatch[1];
  }

  // 2) Root and module build.gradle(.kts)
  const texts = [...extraTexts];
  for (const rel of ['build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts']) {
    const t = await readTextIfExists(fsApi, `${root}/${rel}`);
    if (t) texts.push(t);
  }

  for (const text of texts) {
    if (!text) continue;
    // id 'com.android.application' version '8.7.2' or id("com.android.application") version "8.7.2"
    let m = text.match(/id\s*\(?\s*['"]com\.android\.(?:application|library)['"]\s*\)?\s*version\s*\(?\s*['"]([0-9]+\.[0-9]+[^'"]*)['"]/);
    if (m) return m[1];
    // classpath 'com.android.tools.build:gradle:8.5.2'
    m = text.match(/com\.android\.tools\.build:gradle:([0-9]+\.[0-9]+[^'"\s)]*)/);
    if (m) return m[1];
  }

  return null;
}

/**
 * Inspect gradle/wrapper/gradle-wrapper.properties and wrapper script/jar availability.
 */
export async function detectWrapperInfo(fsApi, projectRootUrl) {
  const root = String(projectRootUrl || '').replace(/\/+$/, '');
  const propsText = await readTextIfExists(fsApi, `${root}/gradle/wrapper/gradle-wrapper.properties`);
  let wrapperGradleVersion = null;
  if (propsText) {
    const m = propsText.match(/distributionUrl\s*=.*gradle-([0-9]+\.[0-9]+(?:\.[0-9]+)?)(?:-[a-zA-Z0-9]+)?\.zip/);
    if (m) wrapperGradleVersion = m[1];
  }

  let hasGradlew = false;
  let hasWrapperJar = false;
  try {
    hasGradlew = !!(await fsApi(`${root}/gradlew`).exists());
  } catch (_) {}
  try {
    hasWrapperJar = !!(await fsApi(`${root}/gradle/wrapper/gradle-wrapper.jar`).exists());
  } catch (_) {}

  return {
    wrapperGradleVersion,
    hasGradlew,
    hasWrapperJar,
    hasFullWrapper: hasGradlew && hasWrapperJar,
  };
}

/**
 * Parse compileSdk / minSdk / targetSdk / versionCode / versionName / javaSourceVersion
 * supporting both Groovy DSL, Kotlin DSL, and AGP 9 compileSdk { version = release(36) }.
 */
export function parseBuildGradleHints(text) {
  const out = {};
  if (!text) return out;

  // compileSdk { version = release(36) } or compileSdk = 35 or compileSdk 34 or compileSdkVersion(34)
  let c = text.match(/compileSdk\s*\{\s*version\s*=\s*release\s*\(\s*(\d+)\s*\)/);
  if (!c) c = text.match(/compileSdk(?:Version)?\s*(?:=|\(|\s)\s*(\d+)/);
  if (c) out.compileSdk = c[1];

  const mn = text.match(/minSdk(?:Version)?\s*(?:=|\(|\s)\s*(\d+)/);
  if (mn) out.minSdk = mn[1];

  const tg = text.match(/targetSdk(?:Version)?\s*(?:=|\(|\s)\s*(\d+)/);
  if (tg) out.targetSdk = tg[1];

  const vc = text.match(/versionCode\s*(?:=|\s)\s*(\d+)/);
  if (vc) out.versionCode = vc[1];

  const vn = text.match(/versionName\s*(?:=|\s)\s*['"]([^'"]+)['"]/);
  if (vn) out.versionName = vn[1];

  if (/JavaVersion\.VERSION_1_8|jvmTarget\s*=\s*['"](?:1\.)?8['"]|JVM_1_8/.test(text)) out.javaSourceVersion = '8';
  if (/JavaVersion\.VERSION_11|jvmTarget\s*=\s*['"]11['"]|JVM_11/.test(text)) out.javaSourceVersion = '11';
  if (/JavaVersion\.VERSION_17|jvmTarget\s*=\s*['"]17['"]|JVM_17/.test(text)) out.javaSourceVersion = '17';
  if (/JavaVersion\.VERSION_21|jvmTarget\s*=\s*['"]21['"]|JVM_21/.test(text)) out.javaSourceVersion = '21';

  return out;
}

/**
 * Resolve CI JDK, Gradle version, and build-tools.
 * Priority for Gradle: wrapper (if >= AGP minimum) > AGP table > default (8.9).
 * Priority for CI JDK: never below AGP minJdk (17 for AGP 8+), regardless of compileOptions sourceCompatibility!
 */
export function resolveCiEnvironment({
  agpVersion = null,
  wrapperGradleVersion = null,
  javaSourceVersion = '17',
  preferredCiJdk = null,
  compileSdk = '34',
} = {}) {
  const compat = lookupAgpCompatibility(agpVersion);
  const warnings = [];

  let gradleVersion = compat.minGradle || '8.9';
  let gradleSource = agpVersion ? `agp-${agpVersion}` : 'default';

  if (wrapperGradleVersion) {
    if (compareSemver(wrapperGradleVersion, compat.minGradle) >= 0) {
      gradleVersion = wrapperGradleVersion;
      gradleSource = 'wrapper';
    } else {
      warnings.push(
        `gradle-wrapper.properties specifies ${wrapperGradleVersion}, but AGP ${agpVersion || '8.x'} requires >= ${compat.minGradle}. Using ${compat.minGradle} on CI.`
      );
      gradleVersion = compat.minGradle;
      gradleSource = 'agp-override';
    }
  }

  const minJdkNum = parseInt(compat.minJdk || '17', 10) || 17;
  const prefNum = preferredCiJdk ? parseInt(preferredCiJdk, 10) : minJdkNum;
  const resolvedJdkNum = Number.isFinite(prefNum) ? Math.max(minJdkNum, prefNum) : minJdkNum;

  if (preferredCiJdk && parseInt(preferredCiJdk, 10) < minJdkNum) {
    warnings.push(
      `Source compatibility is Java ${javaSourceVersion || preferredCiJdk}, but CI JDK bumped to ${resolvedJdkNum} (required by AGP).`
    );
  } else if (javaSourceVersion && parseInt(javaSourceVersion, 10) < minJdkNum) {
    warnings.push(
      `compileOptions uses Java ${javaSourceVersion}; CI runner uses JDK ${resolvedJdkNum} as required by AGP.`
    );
  }

  const sdkNum = parseInt(compileSdk, 10) || 34;
  const buildToolsVersion = sdkNum >= 35 ? `${sdkNum}.0.0` : '34.0.0';

  return {
    agpVersion: agpVersion || 'unknown',
    gradleVersion,
    gradleSource,
    ciJdkVersion: String(resolvedJdkNum),
    javaSourceVersion: String(javaSourceVersion || '17'),
    buildToolsVersion,
    warnings,
  };
}

/**
 * Classify common GitHub Actions Android build errors for actionable diagnosis + one-tap fix.
 */
export function classifyBuildError(logText) {
  const txt = String(logText || '');
  if (!txt) return null;

  // 1) Java / JDK mismatch
  const jdkMatch = txt.match(/requires (?:Java|JDK) (\d+)/i) || txt.match(/Android Gradle plugin requires Java (\d+)/i);
  if (jdkMatch || /Unsupported class file major version/i.test(txt)) {
    const req = (jdkMatch && jdkMatch[1]) || (/major version 65/i.test(txt) ? '21' : '17');
    return {
      code: 'JDK_MISMATCH',
      title: `CI needs JDK ${req}`,
      explanation: `Gradle / AGP failed because the CI runner JDK was older than Java ${req}. (compileOptions can stay Java 11/8 while CI JDK is ${req}.)`,
      fixLabel: `Set CI JDK to ${req} & Rebuild`,
      fixAction: { type: 'set_ci_jdk', value: String(req) },
    };
  }

  // 2) Gradle version too old for AGP
  const gradleMatch = txt.match(/Minimum supported Gradle version is ([0-9.]+)/i);
  if (gradleMatch) {
    const reqGradle = gradleMatch[1];
    return {
      code: 'GRADLE_VERSION',
      title: `Gradle >= ${reqGradle} required`,
      explanation: `Your AGP version requires Gradle ${reqGradle} or newer.`,
      fixLabel: `Use Gradle ${reqGradle} & Rebuild`,
      fixAction: { type: 'set_gradle_version', value: reqGradle },
    };
  }

  // 3) Keystore not found on CI
  if (/Keystore file .* not found|signingConfig.*does not exist|keystore.*No such file/i.test(txt)) {
    return {
      code: 'KEYSTORE_NOT_FOUND',
      title: 'Local keystore path not found on CI',
      explanation: 'build.gradle references a local keystore file path that is not uploaded to GitHub. Select your keystore in Build Settings (uses encrypted GitHub Secrets) or build Debug.',
      fixLabel: null,
      fixAction: null,
    };
  }

  // 4) SDK License or missing compileSdk
  if (/License for package .* not accepted/i.test(txt)) {
    return {
      code: 'SDK_LICENSE',
      title: 'Android SDK license not accepted',
      explanation: 'SDK license acceptance failed for a required package. Regenerating workflow with strict sdkmanager check can resolve this.',
      fixLabel: 'Regenerate Workflow & Rebuild',
      fixAction: { type: 'regen_workflow' },
    };
  }

  const sdkMiss = txt.match(/failed to find target with hash string 'android-(\d+)'/i) || txt.match(/compileSdkVersion (\d+) is not installed/i);
  if (sdkMiss) {
    return {
      code: 'MISSING_PLATFORM',
      title: `Android platform ${sdkMiss[1]} missing`,
      explanation: `CI workflow did not install platforms;android-${sdkMiss[1]}.`,
      fixLabel: `Install API ${sdkMiss[1]} & Rebuild`,
      fixAction: { type: 'set_compile_sdk', value: sdkMiss[1] },
    };
  }

  // 5) Dependency resolution
  if (/Could not resolve |Could not find .*:/i.test(txt)) {
    return {
      code: 'DEPENDENCY_RESOLVE',
      title: 'Dependency resolution failed',
      explanation: 'Gradle could not download one or more dependencies. Check repositories in settings.gradle or dependency coordinates in build.gradle.',
      fixLabel: null,
      fixAction: null,
    };
  }

  // 6) No APK/AAB produced
  if (/ERROR:\s*no APK\/AAB produced/i.test(txt)) {
    return {
      code: 'NO_OUTPUT',
      title: 'Build finished but no APK/AAB found',
      explanation: 'Check module name or product flavor output directory.',
      fixLabel: null,
      fixAction: null,
    };
  }

  return null;
}
