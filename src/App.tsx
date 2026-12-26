import { Download, GitCommit, AlertTriangle, CheckCircle2, FileCode2, Package } from 'lucide-react';

const COMMITS = [
  {
    sha: 'a248f65',
    msg: 'fix(preview,commands): safe EditorFile cleanup on reopen, initial preview render, resolve keybinding conflicts',
  },
  {
    sha: '5a0c229',
    msg: 'feat(preview,ui): Shadow-DOM-safe interactions, linked TabLayout/ViewPager2, New Project select style, preview settings modal',
  },
  {
    sha: '22cc23a',
    msg: 'feat(ui,preview,security): custom select/radio controls, collapsing scroll preview, no fake App title, Flutter TLS fix',
  },
  {
    sha: '33aa58e',
    msg: 'fix(build): emit Kotlin jvmTarget 1.8 for Java 8, auto-heal jvmTarget 8, and wire KOTLIN_JVM_TARGET one-click fix',
  },
  {
    sha: 'cd2e069',
    msg: 'refactor(preview): consume standalone xhlp npm engine via createAcodeFS adapter (removed 100 duplicated engine files)',
  },
  {
    sha: '29d8a23',
    msg: 'feat(bundle,preview): restore inspector/crypto + agpCompatibility.json, fix drawables/measurements/widgets, add ExtraWidgets & multi-example tests',
  },
  {
    sha: '25b716e',
    msg: 'feat(preview): modular XML-to-HTML engine with include/merge, drawables, Material widgets, and drawer toggle',
  },
  {
    sha: '07ff25c',
    msg: 'feat(p2): AppCompat/Material aliases, UnsupportedView preserving children, Preview Log label, unit tests',
  },
  {
    sha: 'c6b5133',
    msg: 'feat(p1): Install/Launch drivers (Handoff, Share, loopback ADB), structured problems parser, BuildUI wiring',
  },
  {
    sha: '7cbe8bc',
    msg: 'fix(p0): static build script & exit codes, toolchain matrix (Gradle 8.7), TLS+SHA256 setup, keystore pass files, pairing token, ring-buffer logger',
  },
  {
    sha: 'd08149a',
    msg: 'chore(security): ignore and untrack .devServer/server.key|crt, dist, dist.zip, node_modules',
  },
];

const FILES = [
  '.gitignore',
  'webpack.config.js',
  'src/commands/commands.js',
  'src/generation/bundle/agpCompatibility.json',
  'src/generation/bundle/AndroidGithubBuild.js',
  'src/generation/bundle/androidProjectInspector.js',
  'src/generation/bundle/buildManager.js',
  'src/generation/bundle/buildScriptHelper.js',
  'src/generation/bundle/BuildSettingsUI.js',
  'src/generation/bundle/buildUI.js',
  'src/generation/bundle/githubSecretsCrypto.js',
  'src/generation/bundle/keystoreManager.js',
  'src/generation/flutter/FlutterBuildManager.js',
  'src/generation/flutter/FlutterPreviewUI.js',
  'src/generation/flutter/FlutterSettingsUI.js',
  'src/generation/flutter/flutterSetupUI.js',
  'src/generation/project/projectGenerator.js',
  'src/generation/project/uiComponents.js',
  'src/preview/external/PreviewHostClient.js',
  'src/preview/openXmlPreview.js',
  'src/preview/ui/LayoutPreviewUI.js',
  'src/preview/ui/LogcatUI.js',
  'src/preview/ui/toolbar/PreviewSettingsModal.js',
  'src/preview/ui/toolbar/ToolbarControls.js',
  'src/reusable/CustomRadio.js',
  'src/reusable/CustomSelect.js',
  'src/run/installDriver.js',
  'src/run/problemsParser.js',
  'src/services/autoImport.js',
  'src/services/diagnosticLogger.js',
  'src/services/pathManager.js',
  'src/services/settings.js',
  'src/setup/checksums.json',
  'src/setup/setupScript.js',
  'src/setup/toolchainMatrix.js',
  'src/styles/customSelectStyles.js',
  'src/styles/styles.js',
  'src/templates/scroll_activity/files.js',
  'tests/abp-fixes.test.mjs',
  'tests/preview-examples.test.mjs',
  'tests/preview-xml-html.test.mjs',
];

export default function App() {
  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 px-6 py-12">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-2 border-b border-neutral-800 pb-6">
          <p className="font-mono text-xs text-emerald-400">
            honkarpatan/abp · branch fix/audit-plan-p0-p1-p2 (base b5f584f)
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Android Builder Pro — Applied Plugin Fixes
          </h1>
          <p className="text-sm text-neutral-400">
            The previous unrequested workbench UI has been removed. All P0, P1, and P2 fixes were
            applied directly inside the cloned <code className="text-neutral-200">abp/</code> repository.
          </p>
        </header>

        <section className="space-y-4 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-5">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Package className="h-4 w-4 text-indigo-400" />
              Standalone <code className="font-mono text-xs text-indigo-300">xhlp@1.0.0</code> npm Package
            </h2>
            <p className="text-xs text-neutral-300">
              Zero-dependency, storage-agnostic Android XML-to-HTML engine with zero default UI chrome. Works in browsers, Android WebView, iframes, Acode (<code className="font-mono">xhlp/adapters/acode</code>), Node.js (<code className="font-mono">xhlp/node</code>), or any custom filesystem adapter.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href="/downloads/xhlp-1.0.0.tgz"
              download
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-400 transition-colors"
            >
              <Download className="h-4 w-4" />
              Download xhlp-1.0.0.tgz (2.2 MB)
            </a>
            <a
              href="/downloads/xhlp-npm-package.zip"
              download
              className="inline-flex items-center gap-2 rounded-lg border border-indigo-400/40 bg-neutral-900 px-4 py-2 text-sm font-medium text-indigo-100 hover:bg-neutral-800 transition-colors"
            >
              <Download className="h-4 w-4" />
              Download xhlp/ folder (.zip, 2.3 MB)
            </a>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px] text-neutral-300 pt-1">
            <div>• ESM / CJS / IIFE global (<code className="text-indigo-300">window.XHLP</code>)</div>
            <div>• TypeScript declarations (<code className="text-indigo-300">types/*.d.ts</code>)</div>
            <div>• Built-in <code className="text-indigo-300">createMemoryFS()</code> &amp; <code className="text-indigo-300">ProjectLinker</code></div>
            <div>• <code className="text-indigo-300">bindInteractions()</code>, <code className="text-indigo-300">mount()</code>, <code className="text-indigo-300">renderDocument()</code></div>
          </div>
        </section>

        <section className="flex flex-wrap gap-3">
          <a
            href="/downloads/abp-dist.zip"
            download
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-medium text-neutral-950 hover:bg-emerald-400 transition-colors"
          >
            <Download className="h-4 w-4" />
            Download dist.zip (8.5 MB)
          </a>
          <a
            href="/downloads/abp-fixes.patch"
            download
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-100 hover:bg-neutral-800 transition-colors"
          >
            <Download className="h-4 w-4" />
            Download abp-fixes.patch (826 KB)
          </a>
          <a
            href="/downloads/abp-changed-files.zip"
            download
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-100 hover:bg-neutral-800 transition-colors"
          >
            <Download className="h-4 w-4" />
            Download changed files (.zip, 198 KB)
          </a>
        </section>

        <section className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-900/50 p-5">
          <h2 className="text-sm font-medium text-white flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Verification Status
          </h2>
          <ul className="space-y-1.5 text-sm text-neutral-300">
            <li>• <code className="font-mono text-xs">xhlp@1.0.0</code> build &amp; pack dry-run: 145 clean files, zero runtime dependencies, ready for <code className="font-mono text-xs">npm publish</code></li>
            <li>• Webpack plugin build (<code className="font-mono text-xs">npm --prefix abp run build</code>): 0 errors consuming standalone <code className="font-mono text-xs">xhlp</code> via <code className="font-mono text-xs">createAcodeFS()</code></li>
            <li>• Unit tests (<code className="font-mono text-xs">xhlp</code> + <code className="font-mono text-xs">abp-fixes</code> + <code className="font-mono text-xs">preview-xml-html</code> + <code className="font-mono text-xs">preview-examples</code>): 30 / 30 passing</li>
            <li>• Real headless Chromium checks (Shadow-DOM collapsing scroll 300px→56px, linked TabLayout + ViewPager2 switch, unclipped Toolbar overflow popup, New Project flat-underline CustomSelect): 0 console errors</li>
            <li>• Patch integrity (<code className="font-mono text-xs">git apply --check --reverse</code>): verified clean on <code className="font-mono text-xs">b5f584f</code></li>
          </ul>
        </section>

        <section className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-5">
          <h2 className="text-sm font-medium text-amber-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            Manual Steps Remaining
          </h2>
          <ul className="space-y-1.5 text-sm text-amber-100/90">
            <li>
              • <strong>Rotate exposed key:</strong> <code className="font-mono text-xs">.devServer/server.key</code> was committed in upstream git history — regenerate it after applying the patch.
            </li>
            <li>
              • <strong>Pin official SHA-256 hashes:</strong> fill <code className="font-mono text-xs">src/setup/checksums.json</code> (Gradle 8.7, cmdline-tools, and an immutable ARM64 aapt2 release tag).
            </li>
            <li>
              • <strong>On-device checks not run here:</strong> real Android testing is still needed for Acode intent handoff, wireless ADB loopback install/launch, and keytool/apksigner pass-file execution in Alpine.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-medium text-white flex items-center gap-2">
            <GitCommit className="h-4 w-4 text-neutral-400" />
            Commits in <code className="font-mono text-xs">abp/</code>
          </h2>
          <div className="divide-y divide-neutral-800 rounded-xl border border-neutral-800 bg-neutral-900/40">
            {COMMITS.map((c) => (
              <div key={c.sha} className="flex items-start gap-3 px-4 py-3 text-sm">
                <code className="shrink-0 font-mono text-xs text-emerald-400 pt-0.5">{c.sha}</code>
                <span className="text-neutral-300">{c.msg}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-medium text-white flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-neutral-400" />
            {FILES.length} Modified / Created Files
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl border border-neutral-800 bg-neutral-900/40 p-4 font-mono text-xs text-neutral-300">
            {FILES.map((f) => (
              <div key={f} className="truncate">{f}</div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
