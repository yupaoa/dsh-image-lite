/**
 * dsh-image-lite — Client half.
 *
 * - the dsh-image-lite card on the Plugins page (`plugins.bundle.config`, key
 *   `dsh-image-lite`): a self-contained model library (providers + models
 *   CRUD, stored in this entry's volatile `providers` field) next to the
 *   quick config (default model + default image spec → `active` /
 *   `activeAspect`). The UI is entirely its own (a compact provider row +
 *   inline form + quick-config pickers), with no other plugin required.
 * - Right sidebar tab 「生图工作台」: two-stage registration
 *   (sidebarRightTabs.register type + keyed `sidebar.right.pane.tab` body),
 *   corner entry in `conversation.session.header.corner`, and the panel
 *   closed loop: model pick / 7-stop aspect (both live from the entry),
 *   reference images (recent results / upload / paste), generate, result
 *   gallery + lightbox + "keep editing".
 * - `tool.call.toolview` for image_generate_lite: inline result cards,
 *   lightbox, and a "use this one" button that shares refs with the panel.
 *
 * Everything reads and writes one entry (`image-gen-lite`); no cross-plugin
 * configuration reads. The 出图/attachment/credential plumbing lives on the
 * host half.
 */
window.__ModuleLoader__.load({
  id: 'dsh-image-lite',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    // Glyphs are drawn here instead of imported. `@deepseek-ai/dsh-client-ui-primitives`
    // exports no generic icon set (only its own `GuideArtwork*` illustrations), and a
    // third-party client's module table need not resolve it at all — so every glyph
    // used to fall through to a text label. Local SVGs render on any release, keep the
    // product's stroke weight, and inherit `currentColor` from the button around them.
    const glyph = (props, ...children) => React.createElement('svg', {
      width: props.size ?? 16,
      height: props.size ?? 16,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.4,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      className: props.className,
      'aria-hidden': 'true',
      focusable: 'false',
    }, ...children)
    const glyphPath = (d, extra) => React.createElement('path', { d, ...extra })

    function IconClose(props) {
      return glyph(props, glyphPath('M4.6 4.6l6.8 6.8'), glyphPath('M11.4 4.6l-6.8 6.8'))
    }

    function IconTrash(props) {
      return glyph(props,
        glyphPath('M3 4.4h10'),
        glyphPath('M6.4 4.4V3.1h3.2v1.3'),
        glyphPath('M4.7 4.4l.6 8.1a.9.9 0 0 0 .9.8h3.6a.9.9 0 0 0 .9-.8l.6-8.1'),
        glyphPath('M6.8 6.8v4.2'),
        glyphPath('M9.2 6.8v4.2'))
    }

    function IconPlus(props) {
      return glyph(props, glyphPath('M8 3.6v8.8'), glyphPath('M3.6 8h8.8'))
    }

    function IconSparkle(props) {
      return glyph(props, glyphPath('M8 2.6c.55 2.5 1.9 3.85 4.4 4.4-2.5.55-3.85 1.9-4.4 4.4-.55-2.5-1.9-3.85-4.4-4.4 2.5-.55 3.85-1.9 4.4-4.4Z'))
    }

    // The 开始 guide capsule draws a fixed-palette 36px illustration (the same
    // contract the shipped `GuideArtwork*` components follow): one framed
    // picture, the studio's own output at its simplest, so the card stops
    // showing the guide's cube placeholder. Flat #539CFA keeps it legible on the
    // guide's dark card; the plugin row's icon in `assets/icon.svg` carries the
    // same drawing as a gradient, where it sits beside other gradient icons.
    function StudioArtwork({ size = 36, className } = {}) {
      return React.createElement('svg', {
        width: size,
        height: size,
        className,
        viewBox: '0 0 36 36',
        fill: 'none',
        xmlns: 'http://www.w3.org/2000/svg',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        React.createElement('rect', { x: 7, y: 9.5, width: 22, height: 17, rx: 3.2, stroke: '#539CFA', strokeWidth: 2.2 }),
        React.createElement('path', {
          d: 'M9.6 23.4l4.5-4.4a2.1 2.1 0 0 1 2.9 0l2.1 2.1',
          stroke: '#539CFA', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round',
        }),
        React.createElement('circle', { cx: 13.4, cy: 15.3, r: 1.85, fill: '#539CFA' }),
      )
    }
    // A `position: fixed` overlay is still clipped when an ancestor creates a
    // containing block (`transform` / `filter` / `contain`) — the right sidebar
    // does. A portal into document.body keeps the lightbox on the real viewport,
    // full-window, like the viewer the conversation uses for its own images.
    let portalFactory = null
    try {
      const reactDom = require('react-dom')
      if (typeof reactDom?.createPortal === 'function') portalFactory = reactDom.createPortal
    } catch {
      portalFactory = null
    }
    const ENTRY_NS = 'image-gen-lite'
    const LOCALE_NS = 'image-gen-lite'
    const RPC_CHANNEL = '/image-gen-lite'
    const TAB_ID = 'dsh-image-lite'
    const TAB_KIND = 'image-gen-lite'
    const TOOL_NAME = 'image_generate_lite'
    // Upstream of this file: index.js / wire.js own the same values. A client
    // bundle cannot import them, so keep the two sides in step by hand.
    const ASPECTS = ['1:1', '3:2', '2:3', '3:4', '4:3', '16:9', '9:16', 'auto']
    const SUPPORTED_FORMAT = 'openai-images'
    const MAX_REFS = 5
    const SHARE_EVENT = 'dsh-image-lite-updated'
    const API_FORMATS = [
      { id: 'openai-images', note: '/images/generations · /images/edits' },
      { id: 'xai-images', note: 'aspect_ratio' },
      { id: 'gemini-image', note: 'generateContent' },
      { id: 'openai-chat-image', note: 'chat completions' },
    ]
    // Keep in sync with wire.js MODEL_LIST_FORMATS: these expose an
    // OpenAI-style authenticated GET /models endpoint.
    const MODEL_LIST_FORMATS = ['openai-images', 'openai-chat-image', 'xai-images']
    const MODEL_FETCH_TIMEOUT_MS = 15000

    const en = {
      title: 'Image studio',
      cornerTooltip: 'Open the image studio',
      guideTitle: 'Image studio',
      guideDescription: 'Generate and iteratively edit images with the configured model.',
      model: 'Image model',
      modelPlaceholder: 'Pick a model',
      libEmpty: 'The model library is empty. Add a provider on the Plugins page (open the dsh-image-lite card).',
      aspect: 'Aspect ratio',
      refs: 'Reference images',
      refsEmpty: 'No references yet. Upload, paste, or click "keep editing" on a result below.',
      refsFull: 'Up to 5 reference images.',
      refsPartial: 'Only part of the selection was added — up to 5 references fit.',
      cancelled: 'Generation cancelled.',
      upload: 'Upload',
      clear: 'Clear',
      clearHint: 'Clear references, prompt and results to start a new picture.',
      paste: 'Paste an image here to add it as a reference.',
      refsSelected: 'Selected — press Ctrl+V to paste an image into this box.',
      removeRef: 'Remove reference',
      uploadFailed: 'Upload failed.',
      prompt: 'Describe the image (or the change).',
      promptPlaceholder: 'e.g. a red rabbit with headphones, studio light…',
      generate: 'Generate',
      generating: 'Generating…',
      keyConfigured: 'API key set',
      keyUnset: 'API key missing — set it on the Plugins page under dsh-image-lite.',
      noActive: 'Pick an image model to start.',
      noCwd: 'Session working directory is unavailable; generation is disabled.',
      results: 'Results',
      resultsEmpty: 'Generated images appear here.',
      useThis: 'Keep editing',
      useThisHint: 'Uses this image as the reference for the next generation.',
      errorPrefix: 'Generation failed',
      tvGenerating: 'Generating…',
      tvImage: 'Image',
      tvView: 'View image',
      tvLoading: 'Loading image…',
      tvLoadFailed: 'Could not load image. Click to retry.',
      tvDialog: 'Image preview',
      tvClose: 'Close',
      // settings card
      cardTitle: 'Image studio',
      cardIntro: 'Model library and quick defaults. Everything is stored in this plugin and takes effect on the next generation.',
      lib: 'Model library',
      libEmptyCard: 'No providers yet. Add one below.',
      addProvider: 'Add provider',
      editProvider: 'Edit provider',
      providerName: 'Name',
      providerId: 'ID',
      providerBase: 'Base URL',
      providerFormat: 'API format',
      providerKey: 'API key',
      providerKeyEnv: 'Credential name',
      keyModeEnv: 'Use an env var name',
      keyModeKey: 'Paste the key instead',
      keyPlaceholder: 'sk-… paste the API key',
      keyHint: 'Stored in the DSH credentials service — the config keeps only a masked preview.',
      keyStoredHint: 'Already stored: {hint}. Leave empty to keep it.',
      keySaved: 'Saved: {hint}',
      keyEnvHint: 'Read from the environment (or an existing credential) under this name.',
      keyReplaceHint: 'The old value here is not a credential name — paste the API key to replace it.',
      keyWriteFailed: 'Could not store the API key: {reason}',
      providerModels: 'Models',
      modelsHint: 'A model ID is required. The display name is optional and defaults to the ID.',
      addModel: 'Add model',
      removeModel: 'Remove model',
      modelId: 'Model ID',
      modelName: 'Display name',
      modelIdPlaceholder: 'Model ID',
      modelNamePlaceholder: 'Display name',
      modelIdRequired: 'Model #{n} needs an ID.',
      modelIdDuplicate: 'Model ID "{id}" is used more than once.',
      fetchModels: 'Fetch available models',
      fetchingModels: 'Fetching…',
      fetchNeedsBaseUrl: 'Enter a valid http(s) Base URL first.',
      fetchUnsupported: 'Automatic model discovery is only available for OpenAI-compatible formats.',
      fetchNoRpc: 'The connection service is unavailable; add models manually.',
      fetchEmpty: 'The endpoint returned no models. Add one manually below.',
      fetchFailed: 'Could not fetch models: {reason}',
      fetchTimeout: 'Request timed out (15 seconds).',
      fetchEnvSaveFirst: 'Save the provider first to reuse its credential name, or paste a key to fetch now.',
      fetchSavedKeyHint: 'Stored credentials are reused only for the saved provider target. Save changes or paste a key to fetch.',
      availableModels: 'Available models',
      fetchAdopt: 'Add selected',
      fetchSelectAll: 'Select all',
      fetchDeselectAll: 'Clear selection',
      fetchAlreadyAdded: 'Added',
      fetchClose: 'Close',
      save: 'Save',
      cancel: 'Cancel',
      deleteProvider: 'Delete',
      modelsCount: '{n} models',
      keySet: 'key set',
      keyMissing: 'key missing',
      idTaken: 'This ID is already in use — pick another one.',
      nameTaken: 'A provider with this name already exists — pick another name.',
      nameRequired: 'Give the provider a name or an ID first.',
      saveFailed: 'The configuration form rejected the write — nothing was saved.',
      unsupportedNote: 'only openai-images can generate in this version',
      quick: 'Quick config',
      defaultModel: 'Default model',
      defaultAspect: 'Default image spec',
      quickReady: 'Ready — this is what image_generate_lite uses.',
      sidebar: 'Sidebar',
      sidebarStudio: 'Use the image studio from the sidebar',
      sidebarStudioHint: 'Off applies at once; turning it back on restores the tab and header button after a window refresh. The image_generate_lite tool always works.',
      sidebarSaveFailed: 'Could not save the switch',
      browse: 'Open folder…',
      pickFailed: 'Could not open the folder picker',
      storage: 'Image folder',
      storagePlaceholder: 'Default: <session workspace> / generate/image',
      storageHint: 'Leave empty to store images under generate/image in the session workspace; a relative path is resolved against the workspace.',
      quickUnset: 'Pick a default model and it takes effect on the next call.',
      quickStale: 'The default model no longer exists in the library; pick one again.',
    }
    const zh = {
      title: '生图工作台',
      cornerTooltip: '打开生图工作台',
      guideTitle: '生图工作台',
      guideDescription: '用已配置的模型生成并迭代修改图片。',
      model: '生图模型',
      modelPlaceholder: '选择模型',
      libEmpty: '模型库为空。请到 插件 页面打开 dsh-image-lite 添加供应商。',
      aspect: '图片比例',
      refs: '参考图',
      refsEmpty: '暂无参考图。可上传、粘贴，或在下方结果里点「用这张继续」。',
      refsFull: '最多 5 张参考图。',
      refsPartial: '只加入了其中一部分：参考图最多 5 张。',
      cancelled: '已取消生成。',
      upload: '上传',
      clear: '清空',
      clearHint: '清空参考图、描述和结果，开始新的生成。',
      paste: '粘贴图片即可添加为参考图。',
      refsSelected: '已选中这张参考图框，按 Ctrl+V 粘贴图片。',
      removeRef: '移除参考图',
      uploadFailed: '上传失败。',
      prompt: '描述图片（或要做的改动）。',
      promptPlaceholder: '例如：戴耳机的红色小兔，影棚光…',
      generate: '生成',
      generating: '生成中…',
      keyConfigured: '密钥已配置',
      keyUnset: '密钥缺失 — 请到 插件 页面的 dsh-image-lite 卡片里配置。',
      noActive: '请先选择一个生图模型。',
      noCwd: '会话工作目录不可用，无法生成。',
      results: '结果',
      resultsEmpty: '生成的图片会出现在这里。',
      useThis: '用这张继续',
      useThisHint: '把这张图作为下次生成的参考图。',
      errorPrefix: '生成失败',
      tvGenerating: '正在生成…',
      tvImage: '图片',
      tvView: '查看图片',
      tvLoading: '正在加载图片…',
      tvLoadFailed: '图片加载失败，点击重试。',
      tvDialog: '图片预览',
      tvClose: '关闭',
      cardTitle: '生图工作台',
      cardIntro: '模型库与快速配置。全部存于本插件，下一次生图即刻生效。',
      lib: '模型库',
      libEmptyCard: '还没有供应商。在下方添加一个。',
      addProvider: '添加供应商',
      editProvider: '编辑供应商',
      providerName: '名称',
      providerId: 'ID',
      providerBase: 'Base URL',
      providerFormat: '接口格式',
      providerKey: 'API 密钥',
      providerKeyEnv: '凭据名（环境变量）',
      keyModeEnv: '改用环境变量名',
      keyModeKey: '改回直接填密钥',
      keyPlaceholder: 'sk-… 粘贴 API 密钥',
      keyHint: '保存到 DSH 凭据服务，配置里只留加密预览。',
      keyStoredHint: '已保存：{hint}。留空则保持不变。',
      keySaved: '已保存：{hint}',
      keyEnvHint: '从这个名字的环境变量（或已有凭据）读取。',
      keyReplaceHint: '原来那串不是凭据名，粘贴 API 密钥即可替换。',
      keyWriteFailed: '密钥保存失败：{reason}',
      providerModels: '模型',
      modelsHint: '模型 ID 必填；显示名称可留空，默认与 ID 相同。',
      addModel: '添加模型',
      removeModel: '删除模型',
      modelId: '模型 ID',
      modelName: '显示名称',
      modelIdPlaceholder: '模型 ID',
      modelNamePlaceholder: '显示名称',
      modelIdRequired: '第 {n} 个模型还没有填写 ID。',
      modelIdDuplicate: '模型 ID「{id}」重复了。',
      fetchModels: '获取可用模型',
      fetchingModels: '获取中…',
      fetchNeedsBaseUrl: '请先填写有效的 http(s) Base URL。',
      fetchUnsupported: '当前接口格式不支持自动获取模型，请手动填写。',
      fetchNoRpc: '连接服务不可用，请手动填写模型。',
      fetchEmpty: '接口没有返回可用模型，可以在下方手动添加。',
      fetchFailed: '获取模型失败：{reason}',
      fetchTimeout: '请求超时（15 秒）。',
      fetchEnvSaveFirst: '环境变量凭据请先保存供应商再获取，或直接填入密钥。',
      fetchSavedKeyHint: '已存凭据只用于已保存的供应商地址与格式；请先保存更改或填入密钥再获取。',
      availableModels: '可用模型',
      fetchAdopt: '加入所选',
      fetchSelectAll: '全选',
      fetchDeselectAll: '取消全选',
      fetchAlreadyAdded: '已添加',
      fetchClose: '关闭',
      save: '保存',
      cancel: '取消',
      deleteProvider: '删除',
      modelsCount: '{n} 个模型',
      keySet: '密钥已配',
      keyMissing: '密钥未配',
      idTaken: '该 ID 已被占用，请换一个。',
      nameTaken: '同名供应商已存在，请换一个名称。',
      nameRequired: '请先填写名称或 ID。',
      saveFailed: '配置表单拒绝了这次写入，没有保存成功。',
      unsupportedNote: '本版本仅 openai-images 可出图',
      quick: '快速配置',
      defaultModel: '默认模型',
      defaultAspect: '默认图片规格',
      quickReady: '已就绪 — image_generate_lite 将使用它。',
      sidebar: '侧边栏',
      sidebarStudio: '在侧边栏中使用生图工作台',
      sidebarStudioHint: '关闭立即生效；重新开启后刷新窗口即可恢复标签与按钮。image_generate_lite 工具始终可用。',
      sidebarSaveFailed: '开关保存失败',
      browse: '打开文件夹',
      pickFailed: '无法打开文件夹选择器',
      storage: '图片存放位置',
      storagePlaceholder: '留空则用：会话工作区 / generate/image',
      storageHint: '留空就用会话工作区的 generate/image/ 文件夹；相对路径按工作区解析。',
      quickUnset: '选好默认模型后，下一次调用即生效。',
      quickStale: '默认模型已不在模型库中，请重新选择。',
    }

    function translateFactory(dict) {
      return (key, params) => {
        let text = dict[key] ?? en[key] ?? key
        for (const [name, value] of Object.entries(params ?? {})) {
          text = String(text).replaceAll(`{${name}}`, String(value))
        }
        return text
      }
    }

    const css = {
      panel: { display: 'flex', flexDirection: 'column', gap: 14, padding: 16, color: 'var(--dsw-alias-label-primary)', fontSize: 14 },
      topbar: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginBottom: -6 },
      switch: { position: 'relative', flex: '0 0 auto', width: 40, height: 22, borderRadius: 11, border: 'none', padding: 0, cursor: 'pointer', transition: 'background .15s' },
      switchKnob: { position: 'absolute', top: 3, width: 16, height: 16, borderRadius: 8, background: '#fff', transition: 'left .15s' },
      idle: { opacity: 0.45, cursor: 'not-allowed' },
      section: { display: 'flex', flexDirection: 'column', gap: 8 },
      row: { display: 'flex', alignItems: 'center', gap: 8 },
      heading: { margin: 0, fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)', letterSpacing: '.04em' },
      label: { fontSize: 13, lineHeight: '20px', color: 'var(--dsw-alias-label-secondary)', flex: 'none' },
      hint: { margin: 0, fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)' },
      error: { margin: 0, fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-state-error-primary)' },
      danger: { color: 'var(--dsw-alias-state-error-primary)', borderColor: 'var(--dsw-alias-state-error-primary)' },
      drop: { border: '1px dashed var(--dsw-alias-border-l2)', borderRadius: 8, padding: 8, outline: 'none', transition: 'border-color .12s, background .12s' },
      dropActive: { borderColor: 'var(--dsw-alias-state-focus-border, #4c8dff)', background: 'var(--dsw-alias-interactive-bg-hover)' },
      hintActive: { color: 'var(--dsw-alias-label-primary)' },
      grid: { display: 'flex', flexWrap: 'wrap', gap: 8 },
      resultCard: {
        border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 10, padding: 10,
        background: 'var(--dsw-alias-bg-layer-3)', display: 'flex', flexDirection: 'column', gap: 8,
      },
      chipImg: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
      card: { display: 'flex', flexDirection: 'column', gap: 16, padding: 4, color: 'var(--dsw-alias-label-primary)', fontSize: 14 },
      libRow: {
        display: 'flex', alignItems: 'center', gap: 10, border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: 10, padding: '10px 12px', background: 'var(--dsw-alias-bg-layer-3)',
      },
      libMeta: { fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      formGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, alignItems: 'start' },
    }

    function ensurePanelCss() {
      if (typeof document === 'undefined') return
      let tag = document.querySelector('style[data-plugin-css="dsh-image-lite-panel"]')
      if (!tag) {
        tag = document.createElement('style')
        tag.dataset.plugin = 'dsh-image-lite'
        tag.dataset.pluginCss = 'dsh-image-lite-panel'
        document.head.appendChild(tag)
      }
      tag.textContent = [
        '.dsh-igl-select{--dsh-igl-surface:var(--dsw-static-neutral-bluish-00,#ffffff);box-sizing:border-box;appearance:none;-webkit-appearance:none;height:36px;padding:0 34px 0 12px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));border-radius:10px;background-color:var(--dsh-igl-surface);background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%278%27 height=%275%27%3E%3Cpath d=%27M1 1l3 3 3-3%27 fill=%27none%27 stroke=%27%238a92a0%27 stroke-width=%271.4%27 stroke-linecap=%27round%27/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center;color:var(--dsw-alias-label-primary,#f2f3f5);font:inherit;font-size:13px;line-height:20px;cursor:pointer;outline:none;transition:border-color .14s ease}',
        '.dsh-igl-select:hover:not(:disabled){border-color:var(--dsw-alias-border-l3,var(--dsw-alias-border-l2,rgba(128,128,128,.5)))}',
        '.dsh-igl-select:focus-visible{outline:2px solid var(--dsw-alias-state-focus-border,#5b9dff);outline-offset:2px}',
        '.dsh-igl-select:disabled{opacity:.45;cursor:default}',
        '.dsh-igl-select option{background-color:var(--dsh-igl-surface);color:var(--dsw-alias-label-primary,#f2f3f5)}',
        'body[data-ds-dark-theme] .dsh-igl-select{--dsh-igl-surface:var(--dsw-static-neutral-bluish-875,#1e1f26)}',
        '@media (prefers-reduced-motion:reduce){.dsh-igl-select{transition:none}}',
        '.dsh-igl-input{box-sizing:border-box;height:32px;width:100%;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:0 10px;font:inherit;font-size:14px;line-height:22px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}',
        '.dsh-igl-input:focus{outline:none;border-color:var(--dsw-alias-interactive-bg-selected,var(--dsw-alias-border-l3))}',
        '.dsh-igl-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;border-radius:14px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
        '.dsh-igl-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}',
        '.dsh-igl-btn:disabled{opacity:.5;cursor:default}',
        '.dsh-igl-browse{box-sizing:border-box;height:32px;padding:0 12px;border-radius:16px;gap:6px}',
        '.dsh-igl-primary{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 14px;border-radius:16px;border:none;background:var(--dsw-alias-button-primary-fill,#3b82f6);color:var(--dsw-alias-label-primary-foreground,#fff);font:inherit;font-size:13px;cursor:pointer}',
        '.dsh-igl-primary:hover:not(:disabled){filter:brightness(1.08)}',
        '.dsh-igl-primary:disabled{opacity:.5;cursor:default}',
        '.dsh-igl-icon{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border:none;background:transparent;cursor:pointer;color:var(--dsw-alias-label-tertiary);border-radius:6px;padding:0}',
        '.dsh-igl-icon:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}',
        '.dsh-igl-corner{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}',
        '.dsh-igl-corner:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
        '.dsh-igl-chip{position:relative;width:56px;height:56px;border-radius:8px;overflow:hidden;flex:none;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}',
        '.dsh-igl-chip img{width:100%;height:100%;object-fit:cover;display:block}',
        '.dsh-igl-empty{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary);border:1px dashed var(--dsw-alias-border-l2);border-radius:8px;padding:10px 12px}',
        '.dsh-igl-badge{box-sizing:border-box;display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:10px;background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-layer-1));border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11px;line-height:18px;flex:none}',
        '.dsh-igl-badgeset{box-sizing:border-box;display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:10px;font:inherit;font-size:11px;line-height:18px;flex:none;color:var(--dsw-alias-state-success-primary,var(--dsw-alias-label-tertiary))}',
        '.dsh-igl-badgeset.off{color:var(--dsw-alias-state-error-primary,var(--dsw-alias-label-tertiary))}',
        '.dsh-igl-mchip{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px 0 10px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}',
        '.dsh-igl-candidate{box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:6px;cursor:pointer}',
        '.dsh-igl-candidate:hover{background:var(--dsw-alias-interactive-bg-hover)}',
        '.dsh-igl-candidate input{flex:none;margin:0;accent-color:var(--dsw-alias-button-primary-fill,#3b82f6)}',
        '.dsh-igl-candidate.added{cursor:default;opacity:.6}',
      ].join('')
    }

    // ------------------------------------------------------------ storage + share

    function storageKeyFor(sessionId) {
      return `dsh.image-gen-lite.v1.${typeof sessionId === 'string' && sessionId ? sessionId : 'global'}`
    }

    function normalizeSessionStore(parsed) {
      const store = { refs: [], prompt: '', recent: [] }
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.refs)) {
          store.refs = parsed.refs
            .filter((ref) => ref && typeof ref === 'object' && typeof ref.attachmentId === 'string')
            .slice(0, MAX_REFS)
        }
        if (typeof parsed.prompt === 'string') store.prompt = parsed.prompt
        if (Array.isArray(parsed.recent)) {
          store.recent = parsed.recent
            .filter((row) => row && typeof row === 'object')
            .slice(0, 12)
            .map((row) => ({
              images: Array.isArray(row.images) ? row.images : [],
              paths: Array.isArray(row.paths) ? row.paths : [],
              provider: String(row.provider ?? ''),
              model: String(row.model ?? ''),
              aspect: String(row.aspect ?? ''),
              at: Number(row.at) || 0,
            }))
        }
      }
      return store
    }

    function readSessionStore(sessionId) {
      try {
        const raw = localStorage.getItem(storageKeyFor(sessionId))
        return normalizeSessionStore(raw ? JSON.parse(raw) : null)
      } catch {
        return normalizeSessionStore(null)
      }
    }

    function writeSessionStore(sessionId, store) {
      try {
        localStorage.setItem(storageKeyFor(sessionId), JSON.stringify(store))
      } catch {
        // storage unavailable: the session-scoped state simply does not persist
      }
    }

    /** Share refs from the toolview into the panel's reference list. */
    function shareRefsWithPanel(sessionId, refs) {
      if (!sessionId || !Array.isArray(refs) || refs.length === 0) return
      const store = readSessionStore(sessionId)
      const seen = new Set(store.refs.map((r) => r && r.attachmentId))
      const merged = []
      for (const ref of refs) {
        if (!ref || seen.has(ref.attachmentId)) continue
        seen.add(ref.attachmentId)
        merged.push(ref)
        if (merged.length === MAX_REFS) break
      }
      if (merged.length === 0) return
      store.refs = merged
      writeSessionStore(sessionId, store)
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SHARE_EVENT, { detail: { sessionId } }))
    }

    // ------------------------------------------------------------ model library (pure)

    function emptyActiveValue() {
      return { providerId: '', modelId: '', baseUrl: '', model: '', apiKeyEnv: '', apiFormat: '' }
    }

    /** Mirrors the host's `activeComplete`: every field the 出图 call needs. */
    function activeLooksComplete(active) {
      return !!(active && active.providerId && active.modelId && active.baseUrl
        && active.model && active.apiKeyEnv && active.apiFormat === SUPPORTED_FORMAT)
    }

    /** One provider+model option for the pickers. */
    function providerOptions(providers) {
      const options = []
      for (const provider of Array.isArray(providers) ? providers : []) {
        if (!provider || typeof provider !== 'object') continue
        for (const model of provider.models ?? []) {
          if (!model?.id) continue
          options.push({
            value: `${provider.id}::${model.id}`,
            label: `${provider.name || provider.id} / ${model.name || model.id}`,
            providerId: provider.id,
            modelId: model.id,
            apiFormat: provider.apiFormat,
          })
        }
      }
      return options
    }

    /** Options usable by this version's 出图 layer. */
    function modelOptionsFrom(providers) {
      return providerOptions(providers).filter((o) => o.apiFormat === SUPPORTED_FORMAT)
    }

    /** The six-field `active` value for a chosen option. */
    function buildActiveFromOption(option) {
      if (!option) return emptyActiveValue()
      return {
        providerId: option.providerId,
        modelId: option.modelId,
        baseUrl: option.baseUrl ?? '',
        model: option.modelId,
        apiKeyEnv: option.apiKeyEnv ?? '',
        apiFormat: option.apiFormat,
      }
    }

    /** The currently selected `providerId::modelId`, when it exists in the options. */
    function activeChoiceFor(active, options) {
      if (!active?.providerId || !active?.modelId) return ''
      const choice = `${active.providerId}::${active.modelId}`
      return options.some((o) => o.value === choice) ? choice : ''
    }

    /**
     * Keep `active` consistent with the library after an edit: refresh
     * mutable fields from the (possibly edited) provider, and clear the
     * selection when its provider or model disappeared.
     */
    function syncActiveWithProviders(active, providers) {
      if (!activeLooksComplete(active)) return emptyActiveValue()
      const provider = (providers ?? []).find((p) => p && p.id === active.providerId)
      const model = (provider?.models ?? []).find((m) => m?.id === active.modelId)
      if (!provider || !model) return emptyActiveValue()
      return {
        providerId: provider.id,
        modelId: model.id,
        baseUrl: provider.baseUrl,
        model: model.id,
        apiKeyEnv: provider.apiKeyEnv,
        apiFormat: provider.apiFormat,
      }
    }

    /** Parse the models textarea: `id` or `id  display name` per line. */
    function parseModelLines(text) {
      const models = []
      const seen = new Set()
      for (const rawLine of String(text ?? '').split(/\r?\n/)) {
        const line = rawLine.trim()
        if (line.length === 0 || line.startsWith('#')) continue
        const parts = line.split(/[\t ]{1,}/)
        const id = (parts.shift() ?? '').trim()
        if (id.length === 0 || seen.has(id)) continue
        seen.add(id)
        models.push({ id, name: parts.join(' ').trim() || id })
      }
      return models
    }

    /**
     * Normalize the structured model editor rows. Entirely blank rows are
     * ignored (an accidental "add" should not block saving). A display name
     * without an id, or a repeated id, is reported instead of being dropped.
     */
    function normalizeModelRows(rows) {
      const models = []
      const seen = new Set()
      for (const [index, row] of (Array.isArray(rows) ? rows : []).entries()) {
        const id = String(row?.id ?? '').trim()
        const name = String(row?.name ?? '').trim()
        if (!id && !name) continue
        if (!id) return { error: 'modelIdRequired', index }
        if (seen.has(id)) return { error: 'modelIdDuplicate', index, id }
        seen.add(id)
        models.push({ id, name: name || id })
      }
      return { models }
    }

    /**
     * The editor draft → discoverModels payload. A newly typed key is sent
     * directly; otherwise only a saved provider id can opt into the host's
     * stored credential. Raw credential/env names are never sent over RPC.
     */
    function discoveryPayloadFor(draft) {
      const payload = {
        baseUrl: String(draft?.baseUrl ?? '').trim(),
        apiFormat: draft?.apiFormat || SUPPORTED_FORMAT,
      }
      const typedKey = String(draft?.apiKey ?? '').trim()
      if (draft?.apiKeyMode !== 'env' && typedKey) payload.apiKey = typedKey
      else if (draft?.isNew === false && String(draft?.id ?? '').trim()) payload.providerId = String(draft.id).trim()
      return payload
    }

    /**
     * Append the selected discovered models to the draft without touching any
     * existing row. A discovered name equal to its id is left blank so the
     * "defaults to id" placeholder remains meaningful.
     */
    function mergeDiscoveredModels(rows, candidates, selectedIds) {
      const base = (Array.isArray(rows) ? rows : []).map((row) => ({
        id: String(row?.id ?? ''),
        name: String(row?.name ?? ''),
      }))
      const selected = new Set(selectedIds instanceof Set ? selectedIds : (Array.isArray(selectedIds) ? selectedIds : []))
      const seen = new Set(base.map((row) => row.id.trim()).filter(Boolean))
      const additions = []
      for (const candidate of Array.isArray(candidates) ? candidates : []) {
        const id = String(candidate?.id ?? '').trim()
        if (!id || !selected.has(id) || seen.has(id)) continue
        seen.add(id)
        const name = String(candidate?.name ?? '').trim()
        additions.push({ id, name: name && name !== id ? name : '' })
      }
      return [...base, ...additions]
    }

    /** True when a Base URL is an absolute http(s) URL the host can probe. */
    function isHttpUrl(value) {
      try {
        const protocol = new URL(String(value ?? '').trim()).protocol
        return protocol === 'http:' || protocol === 'https:'
      } catch {
        return false
      }
    }

    /** A fresh, unique-enough provider id from a display name. */
    function slugForProvider(name, taken) {
      const base = String(name ?? '').trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32)
      let id = base || 'provider'
      let n = 2
      while (taken.has(id)) id = `${base || 'provider'}-${n++}`
      return id
    }

    // ---------------------------------------------------------------- RPC

    async function rpcCall(rpc, endpoint, payload, signal) {
      // `signal` rides along to Connection's `rpc.call(channel, endpoint,
      // payload, signal)`, which aborts the request and, through the host
      // bridge, cancels the generation instead of letting it burn tokens.
      const result = await rpc.call(RPC_CHANNEL, endpoint, payload, signal)
      if (!result.ok) throw new Error(result.error?.message ?? String(result.error))
      return result.value
    }

    /**
     * Session-authorized loader first, then our own RPC. The core helper only
     * answers for attachments bound to the session, so a rejection there must
     * fall through instead of killing the tile.
     */
    function createImageLoader(ctx, rpc, sessionId) {
      return async (image, cwd) => {
        const ref = image?.attachment
        const file = image?.path
        if (ref) {
          if (typeof ctx?.uiConversation?.imageUrl === 'function') {
            try {
              const url = await ctx.uiConversation.imageUrl(sessionId, ref)
              if (typeof url === 'string' && url !== '') return url
            } catch {
              // fall through to the plugin channel
            }
          }
          const result = await rpcCall(rpc, 'image', ref)
          return `data:${result.mediaType};base64,${result.dataBase64}`
        }
        if (file) {
          const result = await rpcCall(rpc, 'file', { path: file, cwd: cwd || '' })
          return `data:${result.mediaType};base64,${result.dataBase64}`
        }
        throw new Error('no image to load')
      }
    }

    // ---------------------------------------------------------------- hooks

    function useSnapshot(scope) {
      const [snap, setSnap] = React.useState(() => scope.getSnapshot())
      React.useEffect(() => {
        setSnap(scope.getSnapshot())
        return scope.subscribe(() => setSnap(scope.getSnapshot()))
      }, [scope])
      return snap
    }

    function useSessionStore(sessionId) {
      const [store, setStore] = React.useState(() => readSessionStore(sessionId))
      React.useEffect(() => {
        setStore(readSessionStore(sessionId))
        const onChange = (event) => {
          const detail = event.detail ?? {}
          if (detail.sessionId === undefined || detail.sessionId === sessionId) {
            setStore(readSessionStore(sessionId))
          }
        }
        window.addEventListener(SHARE_EVENT, onChange)
        return () => window.removeEventListener(SHARE_EVENT, onChange)
      }, [sessionId])
      const update = React.useCallback((mutate) => {
        setStore((prev) => {
          const next = typeof mutate === 'function' ? mutate(prev) : { ...prev, ...mutate }
          writeSessionStore(sessionId, next)
          return next
        })
      }, [sessionId])
      return [store, update]
    }

    /** Whether the sidebar studio should be offered (default on). */
    function sidebarStudioEnabled(lite) {
      const value = lite?.getSnapshot?.()?.value
      return value?.sidebarEnabled !== false
    }

    /** The credentials Remote, however this runtime exposes it. */
    function credentialsOf(ctx) {
      return ctx?.remote?.credentials ?? ctx?.get?.('remote')?.credentials
    }

    /** Key-state for a list of credential names, from the credentials Remote. */
    function useKeyStates(ctx, envs, revision) {
      const [states, setStates] = React.useState({})
      const key = envs.filter((e) => typeof e === 'string' && e.length > 0).join('|')
      React.useEffect(() => {
        const list = key ? key.split('|') : []
        const credentials = credentialsOf(ctx)
        if (list.length === 0 || !credentials?.describe) return undefined
        let cancelled = false
        credentials.describe(list).then((response) => {
          if (cancelled) return
          const next = {}
          for (const env of list) next[env] = response?.ok ? response.value?.[env]?.configured === true : false
          setStates(next)
        }).catch(() => {})
        return () => { cancelled = true }
      }, [key, ctx?.remote, revision])
      return states
    }

    /**
     * Store one API key in the credentials service under `name`. The write is
     * what makes the provider usable; the config itself never holds the secret.
     */
    async function writeCredential(ctx, name, secret) {
      const credentials = credentialsOf(ctx)
      if (typeof credentials?.set !== 'function') {
        throw new Error('this DSH build has no writable credentials service')
      }
      const result = await credentials.set(name, secret)
      if (result && result.ok === false) {
        throw new Error(result.error?.message ?? 'credentials.set was rejected')
      }
    }

    /** The credential name a provider's key is stored under. */
    function credentialNameFor(providerId) {
      const slug = String(providerId ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '')
      return `IMAGE_GEN_${slug || 'PROVIDER'}_API_KEY`
    }

    /** `MY_IMAGE_API_KEY` — a name a credential can be resolved by. */
    function looksLikeCredentialName(value) {
      return /^[A-Z][A-Z0-9_]*$/.test(String(value ?? '').trim())
    }

    /** `sk-0****32d`: how a stored key is shown back, never the key itself. */
    function maskSecret(value) {
      const text = String(value ?? '')
      if (text.length < 12) return text ? '*'.repeat(Math.min(text.length, 8)) : ''
      return `${text.slice(0, 4)}****${text.slice(-4)}`
    }

    // ------------------------------------------------------------ image tile

    function ImageTile({ image, load, t, onUse }) {
      const [src, setSrc] = React.useState(null)
      const [failed, setFailed] = React.useState(false)
      const [open, setOpen] = React.useState(false)
      const [tick, setTick] = React.useState(0)
      const key = image?.attachment?.attachmentId ?? image?.path ?? ''
      React.useEffect(() => {
        let cancelled = false
        setFailed(false)
        setSrc(null)
        Promise.resolve()
          .then(() => load(image, undefined))
          .then((url) => { if (!cancelled) setSrc(url) })
          .catch(() => { if (!cancelled) setFailed(true) })
        return () => { cancelled = true }
        // `load` is rebuilt whenever cwd/sessionId arrive, and the `file`
        // endpoint resolves relative paths against that cwd: without it here a
        // tile that loaded before cwd was known never retries.
      }, [key, tick, load])

      if (failed) {
        return React.createElement('button', {
          type: 'button', className: 'dsh-igl-icon',
          style: { width: 'auto', height: 'auto', padding: 4 },
          'aria-label': t('tvLoadFailed'),
          onClick: () => { setFailed(false); setTick((n) => n + 1) },
        }, t('tvLoadFailed'))
      }
      if (!src) return React.createElement('div', { className: 'dsh-igl-chip' })
      return React.createElement(React.Fragment, null,
        React.createElement('button', {
          type: 'button', className: 'dsh-igl-chip', style: { border: 'none', padding: 0, cursor: 'zoom-in' },
          'aria-label': t('tvView'),
          onClick: () => setOpen(true),
        }, React.createElement('img', { src, alt: t('tvImage'), style: css.chipImg })),
        open ? React.createElement(ImageLightbox, { src, t, onClose: () => setOpen(false) }) : null,
        onUse ? React.createElement('button', {
          type: 'button', className: 'dsh-igl-btn',
          title: t('useThisHint'),
          onClick: onUse,
        }, t('useThis')) : null,
      )
    }

    function ImageLightbox({ src, t, onClose }) {
      React.useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        // While the viewer is open the page behind it must not scroll, otherwise
        // a trackpad gesture scrolls the studio panel under the overlay.
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        return () => {
          window.removeEventListener('keydown', onKey)
          document.body.style.overflow = previousOverflow
        }
      }, [onClose])

      const overlay = React.createElement('div', {
        role: 'dialog', 'aria-modal': 'true', 'aria-label': t('tvDialog'), className: 'dsh-igl-lightbox',
        style: {
          // The desktop shell paints its own title bar across the window top and
          // stamps `--dsh-windows-titlebar-height` on <html> (40px on Windows), so
          // a viewport-anchored overlay puts the close button under the window
          // controls. Start below that band; in a plain browser the var is unset
          // and the overlay stays full-window.
          position: 'fixed', top: 'var(--dsh-windows-titlebar-height, 0px)', left: 0, right: 0, bottom: 0,
          zIndex: 2147483000,
          // A column, not a centered stack: the close affordance gets its own row,
          // so it can never sit on top of the image it is dismissing.
          display: 'flex', flexDirection: 'column',
          background: 'rgba(0,0,0,.82)',
        },
        onClick: onClose,
      },
        React.createElement('div', {
          style: { flex: 'none', display: 'flex', justifyContent: 'flex-end', padding: '10px 12px' },
        },
          React.createElement('button', {
            type: 'button', 'aria-label': t('tvClose'),
            style: {
              width: 36, height: 36, border: 'none', borderRadius: '50%', cursor: 'pointer',
              background: 'rgba(255,255,255,.18)', color: '#fff',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            },
            onClick: (event) => { event.stopPropagation(); onClose() },
          }, React.createElement(IconClose, { size: 16 })),
        ),
        React.createElement('div', {
          style: { flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px 24px' },
        },
          React.createElement('img', {
            src, alt: t('tvImage'),
            style: { maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', objectFit: 'contain', borderRadius: 4, boxShadow: '0 18px 60px rgba(0,0,0,.55)' },
            onClick: (event) => event.stopPropagation(),
          }),
        ),
      )

      // No portal runtime (older bundle): still better than a clipped overlay.
      if (!portalFactory || typeof document === 'undefined') return overlay
      return portalFactory(overlay, document.body)
    }

    // ---------------------------------------------------------------- toolview

    function derivePrompt(argsRaw) {
      let parsed
      try { parsed = JSON.parse(argsRaw) } catch { parsed = undefined }
      let prompt
      if (typeof parsed === 'object' && parsed !== null && typeof parsed.prompt === 'string') prompt = parsed.prompt
      const line = String(prompt ?? argsRaw).split('\n', 1)[0] ?? ''
      return line.length > 48 ? `${line.slice(0, 47)}…` : line
    }

    function blockImages(block) {
      const images = []
      for (const part of block?.content ?? []) {
        if (part?.type === 'image' && part.attachment) images.push({ attachment: part.attachment })
      }
      if (images.length > 0) return images
      const text = (block?.content ?? []).filter((p) => p?.type === 'text').map((p) => p.text).join('\n')
      const match = text.match(/Image references \(for image_generate_lite\.referenceImages\): (\[[\s\S]*\])\s*$/)
      if (match) {
        try {
          const refs = JSON.parse(match[1])
          for (const ref of refs) images.push({ attachment: ref })
        } catch { /* fall through to paths */ }
      }
      if (images.length === 0) {
        for (const line of text.split('\n')) {
          const m = line.match(/^\s*-\s+(\S+\.(?:png|jpe?g|webp|gif))\s*$/i)
          if (m) images.push({ path: m[1] })
        }
      }
      return images
    }

    function LiteToolview(props) {
      const { block } = props
      const t = props.t ?? translateFactory(en)
      if (block === undefined) return null
      const phase = typeof props.phase === 'string' ? props.phase : ('kind' in block ? 'result' : 'start')
      const settled = phase === 'result'
      const argsRaw = (settled ? block.call?.argsRaw : block.argsRaw) ?? ''
      const images = settled ? blockImages(block) : []
      // Plain closures: this component owns no hooks, so the early return
      // above stays safe (ImageTile owns its own hook effects).
      const selfLoad = (image, cwd) => createImageLoader(props.ctx, props.rpc, props.sessionId)(image, cwd)
      const load = (image, cwd) => {
        if (image?.attachment && typeof props.loadImage === 'function') {
          return Promise.resolve(props.loadImage(image.attachment))
        }
        return selfLoad(image, cwd ?? props.cwd)
      }
      const textParts = (block?.content ?? []).filter((p) => p?.type === 'text').map((p) => p.text)
      if (textParts.length === 0 && block.error) textParts.push(`${block.error.name ?? 'error'}: ${block.error.code ?? 'failed'}`)
      const text = textParts.join('\n')
      return React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 6, padding: '4px 0' } },
        React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
          React.createElement(IconSparkle, { size: 14 }),
          React.createElement('span', {
            style: { fontSize: 13, lineHeight: '20px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
          }, `${TOOL_NAME}: ${derivePrompt(argsRaw)}`)),
        !settled ? React.createElement('p', { style: css.hint }, t('tvGenerating')) : null,
        settled && block.isError && text ? React.createElement('p', { style: css.error }, text.split('\n', 1)[0]) : null,
        settled && !block.isError && images.length > 0
          ? React.createElement('div', { style: css.grid },
            images.map((image, index) => React.createElement(ImageTile, {
              key: image.attachment?.attachmentId ?? image.path ?? index,
              image,
              load,
              t,
              onUse: image.attachment && props.sessionId
                ? () => shareRefsWithPanel(props.sessionId, [image.attachment])
                : undefined,
            })))
          : null,
        settled && !block.isError && images.length === 0 && text
          ? React.createElement('p', { style: { ...css.hint, whiteSpace: 'pre-wrap' } }, text)
          : null,
      )
    }

    // ------------------------------------------------------- settings card

    /**
     * The 插件配置 card: model library (provider CRUD) + quick config
     * (default model + default image spec). All writes go to this entry's
     * volatile fields through one atomic `mutate`.
     */
    function LiteBundleCard(props) {
      // The seat supplies `t` from the registration's locale; fall back for
      // runtimes that do not (so a missing translator degrades to English
      // instead of throwing during render).
      const t = props.t ?? translateFactory(en)
      const { ctx, liteForm } = props
      const snap = useSnapshot(liteForm)
      const providers = Array.isArray(snap.value?.providers) ? snap.value.providers : []
      const active = snap.value?.active
      const activeAspect = typeof snap.value?.activeAspect === 'string' && snap.value.activeAspect
        ? snap.value.activeAspect : ASPECTS[0]

      const [editing, setEditing] = React.useState(null) // provider draft or null
      const [saving, setSaving] = React.useState(false)
      const [providerError, setProviderError] = React.useState('')
      // Bumped after a credential write so the key badges re-read the service.
      const [keyRevision, setKeyRevision] = React.useState(0)
      const [storageError, setStorageError] = React.useState('')
      const [sidebarError, setSidebarError] = React.useState('')

      const keyStates = useKeyStates(ctx, [active?.apiKeyEnv, ...providers.map((p) => p.apiKeyEnv)], keyRevision)

      const options = React.useMemo(() => modelOptionsFrom(providers), [providers])
      const choice = activeChoiceFor(active, options)

      async function writeProviders(nextProviders, nextActive) {
        setSaving(true)
        let saved = true
        try {
          const result = await liteForm.mutate([
            { op: 'set', path: ['providers'], value: nextProviders },
            { op: 'set', path: ['active'], value: nextActive },
          ])
          // A rejected write (stale revision, read-only form) must say so
          // instead of silently leaving the card unchanged.
          saved = result !== false
        } catch {
          saved = false
        }
        setSaving(false)
        if (!saved) {
          setProviderError(t('saveFailed'))
          return false
        }
        setProviderError('')
        // The stored key changes what `credentials.describe` reports, so the
        // badges have to re-read it even when the credential name stays put.
        setKeyRevision((n) => n + 1)
        return true
      }

      function saveProvider(draft) {
        setProviderError('')
        const outcome = providerFromDraft(draft, providers)
        if (outcome.error) {
          setProviderError(t(outcome.error, {
            n: (outcome.modelIndex ?? 0) + 1,
            id: outcome.modelId ?? '',
          }))
          return
        }
        const provider = outcome.provider
        const secret = String(draft.apiKey ?? '').trim()
        const persist = async () => {
          if (draft.apiKeyMode === 'env') {
            // A plain credential reference: nothing is stored here, the key is
            // read from the environment (or an existing stored credential).
            provider.apiKeyHint = ''
          }
          if (secret) {
            // The secret goes to the credentials service; the config only
            // keeps its name plus a masked preview. The name is derived from
            // the provider id, so a key pasted into a row that used to hold an
            // env-var name replaces that reference instead of overriding it.
            provider.apiKeyEnv = credentialNameFor(provider.id)
            provider.apiKeyHint = maskSecret(secret)
            await writeCredential(ctx, provider.apiKeyEnv, secret)
          }
          const ok = await writeProviders(outcome.nextProviders, syncActiveWithProviders(active, outcome.nextProviders))
          if (ok) setEditing(null)
        }
        void persist().catch((error) => {
          setSaving(false)
          setProviderError(t('keyWriteFailed', { reason: error?.message ?? String(error) }))
        })
      }

      function deleteProvider(id) {
        const nextProviders = providers.filter((p) => p.id !== id)
        void writeProviders(nextProviders, syncActiveWithProviders(active, nextProviders))
          .then((ok) => { if (ok) setEditing(null) })
      }

      function pickModel(value) {
        const option = options.find((o) => o.value === value)
        const provider = providers.find((p) => p.id === option?.providerId)
        const nextActive = option
          ? {
            ...buildActiveFromOption({ ...option, baseUrl: provider?.baseUrl, apiKeyEnv: provider?.apiKeyEnv }),
          }
          : emptyActiveValue()
        // `mutate` resolves false when the form rejected the write (stale
        // revision, read-only); swallowing that leaves the picker bouncing back
        // with no explanation.
        setProviderError('')
        void liteForm.mutate([{ op: 'set', path: ['active'], value: nextActive }])
          .then((result) => { if (result === false) setProviderError(t('saveFailed')) })
          .catch((error) => setProviderError(`${t('saveFailed')} ${error?.message ?? String(error)}`))
      }

      function pickAspect(value) {
        setProviderError('')
        void liteForm.mutate([{ op: 'set', path: ['activeAspect'], value }])
          .then((result) => { if (result === false) setProviderError(t('saveFailed')) })
          .catch((error) => setProviderError(`${t('saveFailed')} ${error?.message ?? String(error)}`))
      }

      function saveSidebarEnabled(next) {
        setSidebarError('')
        liteForm.mutate([{ op: 'set', path: ['sidebarEnabled'], value: next }])
          .then((result) => { if (result === false) setSidebarError(t('sidebarSaveFailed')) })
          .catch((error) => setSidebarError(t('sidebarSaveFailed') + ' ' + (error?.message ?? String(error))))
      }

      function saveOutputDir(value) {
        setStorageError('')
        liteForm.mutate([{ op: 'set', path: ['outputDir'], value }])
          .then((result) => {
            if (result === false) setStorageError(t('saveFailed'))
          })
          .catch((error) => setStorageError(`${t('saveFailed')} ${error?.message ?? String(error)}`))
      }

      const outputDir = typeof snap.value?.outputDir === 'string' ? snap.value.outputDir : ''
      const sidebarOn = snap.value?.sidebarEnabled !== false

      const activeComplete = activeLooksComplete(active)
      // Stale: the selection names a provider/model the library no longer has.
      const activeProvider = active?.providerId ? providers.find((p) => p.id === active.providerId) : undefined
      const activeStale = !!active?.providerId && !(activeProvider?.models ?? []).some((m) => m?.id === active?.modelId)
      const rpc = typeof ctx.get === 'function' ? ctx.get('connection')?.rpc : undefined

      return React.createElement('div', { style: css.card },
        React.createElement('p', { style: css.heading }, t('cardTitle')),
        React.createElement('p', { style: css.hint }, t('cardIntro')),
        // model library
        React.createElement('section', { style: css.section },
          React.createElement('h4', { style: css.heading }, t('lib')),
          providers.length === 0
            ? React.createElement('p', { className: 'dsh-igl-empty' }, t('libEmptyCard'))
            : providers.map((provider) => React.createElement(ProviderRow, {
              key: provider.id,
              provider,
              t,
              keySet: keyStates[provider.apiKeyEnv] === true,
              onEdit: () => setEditing(draftFromProvider(provider)),
              onDelete: () => deleteProvider(provider.id),
            })),
          React.createElement('div', { style: { ...css.row, justifyContent: 'flex-start' } },
            editing === null
              ? React.createElement('button', {
                type: 'button', className: 'dsh-igl-btn',
                onClick: () => setEditing(draftFromProvider(null, providers)),
              }, React.createElement(IconPlus, { size: 12 }), t('addProvider'))
              : null,
          ),
          editing !== null
            ? React.createElement(ProviderForm, {
              key: editing.id || 'new', // remount so the draft resets when switching providers
              draft: editing,
              t,
              rpc,
              formats: API_FORMATS,
              busy: saving,
              onCancel: () => { setEditing(null); setProviderError('') },
              // The form owns the typed values; the outer draft never sees them.
              onSave: (values) => saveProvider(values ?? editing),
            })
            : null,
          providerError ? React.createElement('p', { style: css.error }, providerError) : null,
        ),
        // quick config
        React.createElement('section', { style: css.section },
          React.createElement('h4', { style: css.heading }, t('quick')),
          React.createElement('div', { style: css.row },
            React.createElement('span', { style: css.label }, t('defaultModel')),
            React.createElement('select', {
              className: 'dsh-igl-select', style: { flex: 1, minWidth: 0 },
              value: choice,
              disabled: snap.status !== 'ready',
              'aria-label': t('defaultModel'),
              onChange: (event) => pickModel(event.target.value),
            },
              options.length > 0 ? React.createElement('option', { value: '', disabled: true }, t('modelPlaceholder')) : null,
              options.map((o) => React.createElement('option', { key: o.value, value: o.value }, o.label))),
          ),
          React.createElement('div', { style: css.row },
            React.createElement('span', { style: css.label }, t('defaultAspect')),
            React.createElement('select', {
              className: 'dsh-igl-select', style: { flex: 1, minWidth: 0 },
              value: activeAspect,
              disabled: snap.status !== 'ready',
              'aria-label': t('defaultAspect'),
              onChange: (event) => pickAspect(event.target.value),
            }, ASPECTS.map((a) => React.createElement('option', { key: a, value: a }, a))),
          ),
          activeStale
            ? React.createElement('p', { style: css.error }, t('quickStale'))
            : !activeComplete
              ? React.createElement('p', { style: css.hint }, t('quickUnset'))
              : keyStates[active?.apiKeyEnv] === false
                ? React.createElement('p', { style: css.error }, t('keyUnset'))
                : React.createElement('p', { style: css.hint }, t('quickReady')),
        ),
        // sidebar studio switch
        React.createElement('section', { style: css.section },
          React.createElement('h4', { style: css.heading }, t('sidebar')),
          React.createElement(ToggleRow, {
            label: t('sidebarStudio'),
            hint: t('sidebarStudioHint'),
            checked: sidebarOn,
            disabled: snap.status !== 'ready',
            onChange: (next) => saveSidebarEnabled(next),
          }),
          sidebarError ? React.createElement('p', { style: css.error }, sidebarError) : null,
        ),
        // where the files land
        React.createElement('section', { style: css.section },
          React.createElement('h4', { style: css.heading }, t('storage')),
          React.createElement(OutputDirField, {
            t,
            ctx,
            value: outputDir,
            disabled: snap.status !== 'ready',
            onCommit: saveOutputDir,
            onError: setStorageError,
          }),
          storageError ? React.createElement('p', { style: css.error }, storageError) : null,
          React.createElement('p', { style: css.hint }, t('storageHint')),
        ),
      )
    }

    /** One boolean row: a pill switch plus its label and hint. */
    function ToggleRow({ label, hint, checked, disabled, onChange }) {
      const onColor = 'var(--dsw-alias-state-focus-border, #4c8dff)'
      const offColor = 'var(--dsw-alias-border-l2, #555)'
      return React.createElement('div', {
        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
      },
        React.createElement('div', { style: { minWidth: 0 } },
          React.createElement('span', { style: css.label }, label),
          hint ? React.createElement('p', { style: css.hint }, hint) : null,
        ),
        React.createElement('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': checked,
          'aria-label': label,
          disabled,
          className: 'dsh-igl-switch',
          style: { ...css.switch, background: checked ? onColor : offColor, ...(disabled ? css.idle : null) },
          onClick: () => onChange(!checked),
        }, React.createElement('span', { style: { ...css.switchKnob, left: checked ? 21 : 3 } })),
      )
    }

    /**
     * Native folder chooser. The desktop shell injects
     * `__DSH_DIRECTORY_PICKER__`; other runtimes expose the same picker on the
     * workspace UI service. Resolves the chosen absolute path, or null when the
     * user cancels.
     */
    async function pickFolderPath(ctx) {
      const bridge = globalThis.__DSH_DIRECTORY_PICKER__
      if (bridge !== undefined && typeof bridge.pick === 'function') return await bridge.pick()
      // Read the service through ctx.get, never as `ctx.uiWorkspace`: on cordis
      // 4.x a service that is not in `inject` throws "cannot get property ...
      // without inject" on access, which would skip this fallback entirely
      // instead of reaching it (same trap as the host-side webServer mount).
      let ui
      try { ui = typeof ctx?.get === 'function' ? ctx.get('uiWorkspace') : undefined } catch { ui = undefined }
      if (ui !== undefined && typeof ui.pickDirectory === 'function') return await ui.pickDirectory()
      throw new Error('image_generate_lite: this runtime exposes no directory picker')
    }

    function FolderExplorerIcon() {
      return React.createElement('svg', {
        width: 16,
        height: 16,
        viewBox: '0 0 16 16',
        'aria-hidden': true,
        focusable: 'false',
        style: { display: 'block', flex: 'none' },
      },
        React.createElement('path', {
          d: 'M1.5 4.5C1.5 3.67 2.17 3 3 3h3.1l1.5 1.6H13c.83 0 1.5.67 1.5 1.5V10h-13z',
          fill: '#E6A11D',
        }),
        React.createElement('path', {
          d: 'M1.5 6.2C1.5 5.4 2.14 4.8 2.95 4.8h10.1c.81 0 1.45.6 1.45 1.4v5.5c0 .83-.67 1.5-1.5 1.5H3c-.83 0-1.5-.67-1.5-1.5z',
          fill: '#FFD45A',
        }),
        React.createElement('rect', {
          x: 7.1,
          y: 8.3,
          width: 7,
          height: 4.2,
          rx: 1.6,
          fill: '#2E7BE6',
        }),
        React.createElement('path', {
          d: 'M8.6 9.65h3.7',
          fill: 'none',
          stroke: '#8BC1FF',
          strokeWidth: 0.9,
          strokeLinecap: 'round',
        }),
      )
    }

    /**
     * Text field for the image folder. Its actions (open folder, cancel, save)
     * only show while the field is being edited, so the card stays quiet.
     * An empty value means the default directory.
     */
    function OutputDirField({ t, value, disabled, onCommit, onError, ctx }) {

      const [text, setText] = React.useState(value)
      const [editing, setEditing] = React.useState(false)
      const inputRef = React.useRef(null)
      const ignoreBlur = React.useRef(false)
      React.useEffect(() => { setText(value) }, [value])
      // Internal blurs (save, cancel, a completed picker) must not re-enter
      // onBlur and cancel the value that was just chosen.
      const blurInput = () => { ignoreBlur.current = true; inputRef.current?.blur(); ignoreBlur.current = false }
      // Drop the focus too, so clicking the field again re-opens the buttons.
      const cancel = () => { setText(value); setEditing(false); blurInput() }
      const save = () => {
        const trimmed = String(text ?? '').trim()
        setText(trimmed)
        setEditing(false)
        blurInput()
        if (trimmed !== value) onCommit(trimmed)
      }
      const leave = (event) => { if (ignoreBlur.current) return; if (!event.currentTarget.contains(event.relatedTarget)) cancel() }
      // Keep the focus (and thus the buttons) alive while a button is pressed.
      const hold = (event) => event.preventDefault()
      const browse = async () => {
        if (disabled) return
        try {
          const picked = await pickFolderPath(ctx)
          if (typeof picked !== 'string' || picked.trim().length === 0) return // cancelled
          const next = picked.trim()
          setText(next)
          setEditing(false)
          blurInput()
          if (next !== value) onCommit(next)
        } catch (error) {
          onError?.(t('pickFailed') + ': ' + (error?.message ?? String(error)))
        }
      }
      const actions = editing
        ? [
          React.createElement('button', {
            key: 'browse',
            type: 'button',
            className: 'dsh-igl-btn dsh-igl-browse',
            style: { whiteSpace: 'nowrap' },
            disabled,
            title: t('browse'),
            'aria-label': t('browse'),
            onMouseDown: hold,
            onClick: () => { void browse() },
          }, React.createElement(FolderExplorerIcon), t('browse')),
          React.createElement('button', {
            key: 'cancel',
            type: 'button', className: 'dsh-igl-btn', style: { ...css.danger, height: 32, borderRadius: 16 }, disabled,
            onMouseDown: hold, onClick: cancel,
          }, t('cancel')),
          React.createElement('button', {
            key: 'save',
            type: 'button', className: 'dsh-igl-primary', disabled,
            onMouseDown: hold, onClick: save,
          }, t('save')),
        ]
        : []
      return React.createElement('div', {
        style: { ...css.row, alignItems: 'flex-start' },
        onBlur: leave,
      },
        React.createElement('input', {
          ref: inputRef,
          className: 'dsh-igl-input',
          style: { flex: 1, minWidth: 0 },
          value: text,
          disabled,
          spellCheck: false,
          placeholder: t('storagePlaceholder'),
          'aria-label': t('storage'),
          onFocus: () => setEditing(true),
          onChange: (event) => setText(event.target.value),
          onKeyDown: (event) => {
            if (event.key === 'Enter') { event.preventDefault(); save() }
            else if (event.key === 'Escape') { event.preventDefault(); cancel() }
          },
        }),
        ...actions,
      )
    }

    /**
     * The editor draft for one provider (or a blank one for a new provider).
     * `apiKey` starts empty on purpose: a stored secret is never read back, and
     * an empty field means "keep the key that is already there".
     */
    function draftFromProvider(provider, providers) {
      if (provider === null) {
        void providers
        return {
          isNew: true, id: '', name: '', baseUrl: '', apiFormat: SUPPORTED_FORMAT,
          apiKeyEnv: '', apiKeyHint: '', apiKeyMode: 'key', apiKey: '', models: [],
        }
      }
      const hasStoredKey = typeof provider.apiKeyHint === 'string' && provider.apiKeyHint.length > 0
      const pointsAtName = looksLikeCredentialName(provider.apiKeyEnv)
      return {
        isNew: false,
        id: provider.id,
        name: provider.name ?? '',
        baseUrl: provider.baseUrl ?? '',
        apiFormat: provider.apiFormat ?? SUPPORTED_FORMAT,
        apiKeyEnv: provider.apiKeyEnv ?? '',
        apiKeyHint: provider.apiKeyHint ?? '',
        // A provider that points at a credential name (no stored key) keeps
        // that mode; anything else is a key the user has to paste again.
        apiKeyMode: !hasStoredKey && pointsAtName ? 'env' : 'key',
        apiKey: '',
        models: (provider.models ?? []).map((m) => ({
          id: typeof m?.id === 'string' ? m.id : '',
          // A stored fallback name is the same as the id; show the optional
          // field empty so its "defaults to ID" placeholder makes sense.
          name: typeof m?.name === 'string' && m.name !== m.id ? m.name : '',
        })),
      }
    }

    /**
     * Turn one editor draft into a library write. The editor keeps its typed
     * values in local state, so this is the single place those values become a
     * provider row — pure, so the save path is testable without a DOM.
     * @param draft - the editor's current values (`isNew` marks a fresh row).
     * @param providers - the library to write into.
     * @returns `{error}` when the draft is unusable, else the new row and library.
     */
    function providerFromDraft(draft, providers) {
      const name = String(draft?.name ?? '').trim()
      const id = String(draft?.id ?? '').trim()
      if (!name && !id) return { error: 'nameRequired' }
      // `modelsText` remains a compatibility fallback for drafts written by
      // older versions; the editor now owns an array of `{ id, name }` rows.
      const rawModels = Array.isArray(draft?.models) ? draft.models : parseModelLines(draft?.modelsText)
      const normalizedModels = normalizeModelRows(rawModels)
      if (normalizedModels.error) {
        return {
          error: normalizedModels.error,
          modelIndex: normalizedModels.index,
          modelId: normalizedModels.id,
        }
      }
      // The ID is typed or derived from the name, and it is final: a collision
      // is reported, never silently renamed to `agnes-2`.
      const providerId = id || slugForProvider(name, new Set())
      const provider = {
        id: providerId,
        name: name || id,
        baseUrl: String(draft.baseUrl ?? '').trim(),
        apiFormat: draft.apiFormat || SUPPORTED_FORMAT,
        apiKeyEnv: String(draft.apiKeyEnv ?? '').trim(),
        apiKeyHint: String(draft.apiKeyHint ?? '').trim(),
        models: normalizedModels.models,
      }
      if (!provider.id) return { error: 'nameRequired' }
      // The edited row keeps its own id (the field is locked), so only a new
      // row can clash on the id.
      const exists = providers.some((p) => p.id === provider.id)
      if (draft.isNew !== false && exists) {
        // With no typed ID the collision is really the name's, so name it.
        return { error: id ? 'idTaken' : 'nameTaken' }
      }
      const others = providers.filter((p) => p.id !== provider.id)
      const lowerName = provider.name.toLowerCase()
      // A row keeps its own name even when a legacy duplicate carries it too,
      // so pre-existing duplicates stay editable; renaming onto another name
      // is always refused.
      const stored = providers.find((p) => p.id === provider.id)
      const nameUnchanged = !!stored && String(stored.name ?? '').trim().toLowerCase() === lowerName
      if (!nameUnchanged && others.some((p) => String(p.name ?? '').trim().toLowerCase() === lowerName)) {
        return { error: 'nameTaken' }
      }
      return {
        provider,
        nextProviders: exists
          ? providers.map((p) => (p.id === provider.id ? provider : p))
          : [...providers, provider],
      }
    }

    function ProviderRow({ provider, t, keySet, onEdit, onDelete }) {
      const models = provider.models ?? []
      const format = provider.apiFormat || SUPPORTED_FORMAT
      return React.createElement('div', { style: css.libRow },
        React.createElement('div', { style: { minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 2 } },
          React.createElement('div', { style: css.row },
            React.createElement('span', { style: { fontSize: 13, fontWeight: 600 } }, provider.name || provider.id),
            React.createElement('span', { className: 'dsh-igl-badge' }, format),
            format !== SUPPORTED_FORMAT
              ? React.createElement('span', { className: 'dsh-igl-badge', title: t('unsupportedNote') }, t('unsupportedNote'))
              : null,
            React.createElement('span', {
              className: `dsh-igl-badgeset${keySet ? '' : ' off'}`,
            }, keySet ? t('keySet') : t('keyMissing')),
          ),
          React.createElement('div', { style: { ...css.libMeta, overflow: 'hidden' } },
            `${provider.baseUrl || '—'} · ${t('modelsCount', { n: models.length })}`
            + (provider.apiKeyHint ? ` · ${provider.apiKeyHint}` : '')),
          models.length > 0
            ? React.createElement('div', { style: { ...css.grid, marginTop: 4 } },
              models.map((m) => React.createElement('span', { key: m.id, className: 'dsh-igl-mchip' },
                m.name || m.id)))
            : null,
        ),
        React.createElement('div', { style: { display: 'flex', gap: 6, flex: 'none' } },
          React.createElement('button', { type: 'button', className: 'dsh-igl-btn', onClick: onEdit }, t('editProvider')),
          React.createElement('button', { type: 'button', className: 'dsh-igl-btn', onClick: onDelete, 'aria-label': t('deleteProvider') },
            React.createElement(IconTrash, { size: 12 })),
        ),
      )
    }

    function ProviderForm({ draft, t, rpc, formats, busy, onCancel, onSave }) {
      const [value, setValue] = React.useState(draft)
      const [discovering, setDiscovering] = React.useState(false)
      const [discoverError, setDiscoverError] = React.useState('')
      const [candidates, setCandidates] = React.useState(null)
      const [selectedCandidates, setSelectedCandidates] = React.useState(() => new Set())
      const discoverAbort = React.useRef(null)
      React.useEffect(() => () => {
        const pending = discoverAbort.current
        discoverAbort.current = null
        pending?.abort()
      }, [])
      const locked = busy || discovering
      const models = Array.isArray(value.models) ? value.models : []

      const stopDiscovery = () => {
        const pending = discoverAbort.current
        discoverAbort.current = null
        pending?.abort()
        setDiscovering(false)
      }
      const resetDiscovery = () => {
        stopDiscovery()
        setCandidates(null)
        setSelectedCandidates(new Set())
        setDiscoverError('')
      }
      const set = (key) => (event) => {
        const next = event.target.value
        setValue((v) => ({ ...v, [key]: next }))
        if (key === 'baseUrl' || key === 'apiFormat' || key === 'apiKey' || key === 'apiKeyEnv') resetDiscovery()
      }
      const addModel = () => setValue((v) => ({
        ...v, models: [...(Array.isArray(v.models) ? v.models : []), { id: '', name: '' }],
      }))
      const removeModel = (index) => setValue((v) => ({
        ...v, models: (v.models ?? []).filter((_row, at) => at !== index),
      }))
      const changeModel = (index, key) => (event) => {
        const next = event.target.value
        setValue((v) => ({
          ...v,
          models: (v.models ?? []).map((row, at) => (at === index ? { ...row, [key]: next } : row)),
        }))
      }

      const formatCanDiscover = MODEL_LIST_FORMATS.includes(value.apiFormat)
      const baseUrlValid = isHttpUrl(value.baseUrl)
      const typedDraftKey = value.apiKeyMode !== 'env' && String(value.apiKey ?? '').trim().length > 0
      const normalizedTarget = (url) => String(url ?? '').trim().replace(/\/+$/, '')
      const savedTargetChanged = value.isNew === false && (
        normalizedTarget(value.baseUrl) !== normalizedTarget(draft.baseUrl)
        || value.apiFormat !== (draft.apiFormat || SUPPORTED_FORMAT)
      )
      const envNeedsSave = value.apiKeyMode === 'env' && (
        value.isNew !== false
        || String(value.apiKeyEnv ?? '').trim() !== String(draft.apiKeyEnv ?? '').trim()
      )
      const hasStoredCredential = value.apiKeyMode === 'env'
        ? String(draft.apiKeyEnv ?? '').trim().length > 0
        : String(draft.apiKeyHint ?? '').trim().length > 0
      const needsSaveForCredential = !typedDraftKey && value.isNew === false
        && savedTargetChanged && hasStoredCredential
      const canFetch = formatCanDiscover && baseUrlValid && !!rpc && !envNeedsSave && !needsSaveForCredential
      const fetchTitle = !formatCanDiscover
        ? t('fetchUnsupported')
        : !baseUrlValid
          ? t('fetchNeedsBaseUrl')
          : !rpc
            ? t('fetchNoRpc')
            : envNeedsSave
              ? t('fetchEnvSaveFirst')
              : needsSaveForCredential ? t('fetchSavedKeyHint') : undefined

      const existingIds = new Set(models.map((row) => String(row?.id ?? '').trim()).filter(Boolean))
      const addable = (candidates ?? []).filter((candidate) => !existingIds.has(candidate.id))
      const selectedNewIds = addable
        .filter((candidate) => selectedCandidates.has(candidate.id))
        .map((candidate) => candidate.id)
      const allAddableSelected = addable.length > 0
        && addable.every((candidate) => selectedCandidates.has(candidate.id))

      const toggleCandidate = (id) => setSelectedCandidates((current) => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
      const toggleAllCandidates = () => {
        setSelectedCandidates(allAddableSelected ? new Set() : new Set(addable.map((candidate) => candidate.id)))
      }

      async function fetchModels() {
        if (!canFetch || locked) return
        const controller = new AbortController()
        discoverAbort.current?.abort()
        discoverAbort.current = controller
        let timedOut = false
        const timeout = setTimeout(() => {
          if (discoverAbort.current !== controller) return
          timedOut = true
          controller.abort()
        }, MODEL_FETCH_TIMEOUT_MS)
        setDiscovering(true)
        setDiscoverError('')
        try {
          const result = await rpcCall(rpc, 'discoverModels', discoveryPayloadFor(value), controller.signal)
          if (controller.signal.aborted || discoverAbort.current !== controller) return
          const found = []
          const seen = new Set()
          for (const candidate of Array.isArray(result?.models) ? result.models : []) {
            const id = String(candidate?.id ?? '').trim()
            if (!id || seen.has(id)) continue
            seen.add(id)
            const name = String(candidate?.name ?? '').trim()
            found.push({ id, name: name || id })
          }
          if (found.length === 0) {
            setCandidates(null)
            setSelectedCandidates(new Set())
            setDiscoverError(t('fetchEmpty'))
            return
          }
          const rowIds = new Set((value.models ?? []).map((row) => String(row?.id ?? '').trim()).filter(Boolean))
          setCandidates(found)
          setSelectedCandidates(new Set(found.filter((candidate) => !rowIds.has(candidate.id)).map((candidate) => candidate.id)))
        } catch (error) {
          if (discoverAbort.current !== controller) return
          if (controller.signal.aborted && !timedOut) return
          setCandidates(null)
          setSelectedCandidates(new Set())
          setDiscoverError(t('fetchFailed', {
            reason: timedOut ? t('fetchTimeout') : (error?.message ?? String(error)),
          }))
        } finally {
          clearTimeout(timeout)
          if (discoverAbort.current === controller) {
            discoverAbort.current = null
            setDiscovering(false)
          }
        }
      }

      function adoptCandidates() {
        if (selectedNewIds.length === 0 || locked) return
        setValue((v) => ({
          ...v,
          models: mergeDiscoveredModels(v.models ?? [], candidates ?? [], selectedNewIds),
        }))
        setCandidates(null)
        setSelectedCandidates(new Set())
        setDiscoverError('')
      }

      function cancelForm() {
        stopDiscovery()
        onCancel()
      }

      return React.createElement('div', {
        style: {
          display: 'flex', flexDirection: 'column', gap: 10, padding: 12,
          border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 10,
          background: 'var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1))',
        },
      },
        React.createElement('p', { style: { ...css.heading, fontSize: 13 } }, value.isNew ? t('addProvider') : t('editProvider')),
        React.createElement('div', { style: css.formGrid },
          React.createElement('label', { style: css.row },
            React.createElement('span', { style: css.label }, t('providerName')),
            React.createElement('input', { className: 'dsh-igl-input', value: value.name, onChange: set('name'), 'aria-label': t('providerName') })),
          React.createElement('label', { style: css.row },
            React.createElement('span', { style: css.label }, t('providerId')),
            React.createElement('input', {
              className: 'dsh-igl-input', value: value.id, disabled: !value.isNew,
              placeholder: value.isNew ? 'auto (from name)' : '', onChange: set('id'), 'aria-label': t('providerId'),
            })),
          React.createElement('label', { style: { ...css.row, gridColumn: '1 / -1' } },
            React.createElement('span', { style: css.label }, t('providerBase')),
            React.createElement('input', {
              className: 'dsh-igl-input', value: value.baseUrl, onChange: set('baseUrl'), disabled: locked,
              placeholder: 'https://…/v1', 'aria-label': t('providerBase'),
            })),
          React.createElement('div', { style: { ...css.row, gridColumn: '1 / -1' } },
            React.createElement('span', { style: css.label }, t('providerFormat')),
            React.createElement('select', {
              className: 'dsh-igl-select', value: value.apiFormat, onChange: set('apiFormat'), disabled: locked,
              style: { flex: 1, minWidth: 0 }, 'aria-label': t('providerFormat'),
            }, formats.map((f) => React.createElement('option', { key: f.id, value: f.id }, `${f.id} — ${f.note}`)))),
          React.createElement('div', { style: { gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 4 } },
            React.createElement('div', { style: { ...css.row, justifyContent: 'space-between' } },
              React.createElement('label', { style: css.label }, value.apiKeyMode === 'env' ? t('providerKeyEnv') : t('providerKey')),
              React.createElement('button', {
                type: 'button', className: 'dsh-igl-btn', disabled: locked,
                onClick: () => {
                  resetDiscovery()
                  setValue((v) => ({ ...v, apiKeyMode: v.apiKeyMode === 'env' ? 'key' : 'env' }))
                },
              }, value.apiKeyMode === 'env' ? t('keyModeKey') : t('keyModeEnv'))),
            value.apiKeyMode === 'env'
              ? React.createElement('input', {
                className: 'dsh-igl-input', value: value.apiKeyEnv, onChange: set('apiKeyEnv'), disabled: locked,
                placeholder: 'MY_IMAGE_API_KEY', 'aria-label': t('providerKeyEnv'),
              })
              : React.createElement('input', {
                className: 'dsh-igl-input', type: 'password', autoComplete: 'off', spellCheck: false,
                value: value.apiKey, onChange: set('apiKey'), disabled: locked,
                placeholder: value.apiKeyHint ? t('keySaved', { hint: value.apiKeyHint }) : t('keyPlaceholder'),
                'aria-label': t('providerKey'),
              }),
            value.apiKeyMode === 'env'
              ? React.createElement('span', { style: css.hint }, t('keyEnvHint'))
              : value.apiKeyHint
                ? React.createElement('span', { style: css.hint }, t('keyStoredHint', { hint: value.apiKeyHint }))
                : value.apiKeyEnv && !looksLikeCredentialName(value.apiKeyEnv)
                  ? React.createElement('span', { style: css.hint }, t('keyReplaceHint'))
                  : React.createElement('span', { style: css.hint }, t('keyHint')),
          ),
          React.createElement('div', { style: { gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 6 } },
            React.createElement('div', { style: { ...css.row, justifyContent: 'space-between' } },
              React.createElement('label', { style: css.label }, t('providerModels')),
              React.createElement('button', {
                type: 'button', className: 'dsh-igl-btn',
                disabled: locked || !canFetch,
                title: fetchTitle,
                onClick: () => { void fetchModels() },
              }, discovering ? t('fetchingModels') : t('fetchModels'))),
            React.createElement('span', { style: css.hint }, t('modelsHint')),
            fetchTitle ? React.createElement('span', { style: css.hint }, fetchTitle) : null,
            models.length > 0
              ? React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                models.map((row, index) => React.createElement('div', {
                  key: index, style: { display: 'flex', alignItems: 'center', gap: 8 },
                },
                  React.createElement('input', {
                    className: 'dsh-igl-input', value: row.id, disabled: locked,
                    onChange: changeModel(index, 'id'), placeholder: t('modelIdPlaceholder'),
                    'aria-label': `${t('modelId')} ${index + 1}`, style: { flex: 1, minWidth: 0 },
                  }),
                  React.createElement('input', {
                    className: 'dsh-igl-input', value: row.name, disabled: locked,
                    onChange: changeModel(index, 'name'), placeholder: t('modelNamePlaceholder'),
                    'aria-label': `${t('modelName')} ${index + 1}`, style: { flex: 1, minWidth: 0 },
                  }),
                  React.createElement('button', {
                    type: 'button', className: 'dsh-igl-icon', disabled: locked,
                    onClick: () => removeModel(index), title: t('removeModel'), 'aria-label': `${t('removeModel')} ${index + 1}`,
                  }, React.createElement(IconTrash, { size: 13 })),
                )))
              : null,
            React.createElement('div', { style: { display: 'flex', justifyContent: 'flex-start' } },
              React.createElement('button', {
                type: 'button', className: 'dsh-igl-btn', disabled: locked, onClick: addModel,
              }, React.createElement(IconPlus, { size: 12 }), t('addModel'))),
            discoverError ? React.createElement('p', { style: css.error, role: 'alert' }, discoverError) : null,
            candidates !== null
              ? React.createElement('div', {
                role: 'group', 'aria-label': t('availableModels'),
                style: {
                  display: 'flex', flexDirection: 'column', gap: 6, padding: 8,
                  border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8,
                  background: 'var(--dsw-alias-bg-layer-1)',
                },
              },
                React.createElement('div', { style: { ...css.row, justifyContent: 'space-between' } },
                  React.createElement('span', { style: { ...css.label, fontWeight: 600 } }, t('availableModels')),
                  React.createElement('div', { style: { display: 'flex', gap: 6 } },
                    React.createElement('button', {
                      type: 'button', className: 'dsh-igl-btn',
                      disabled: locked || addable.length === 0, onClick: toggleAllCandidates,
                    }, t(allAddableSelected ? 'fetchDeselectAll' : 'fetchSelectAll')),
                    React.createElement('button', {
                      type: 'button', className: 'dsh-igl-btn',
                      disabled: locked || selectedNewIds.length === 0, onClick: adoptCandidates,
                    }, t('fetchAdopt')),
                    React.createElement('button', {
                      type: 'button', className: 'dsh-igl-icon',
                      title: t('fetchClose'), 'aria-label': t('fetchClose'),
                      onClick: () => {
                        setCandidates(null)
                        setSelectedCandidates(new Set())
                      },
                    }, React.createElement(IconClose, { size: 12 })))),
                React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 220, overflowY: 'auto' } },
                  candidates.map((candidate) => {
                    const already = existingIds.has(candidate.id)
                    return React.createElement('label', {
                      key: candidate.id, className: `dsh-igl-candidate${already ? ' added' : ''}`,
                    },
                      React.createElement('input', {
                        type: 'checkbox', checked: already ? true : selectedCandidates.has(candidate.id),
                        disabled: already || locked,
                        onChange: () => { if (!already) toggleCandidate(candidate.id) },
                      }),
                      React.createElement('span', {
                        style: {
                          fontSize: 13, minWidth: 0, flex: '0 1 auto',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        },
                        title: candidate.id,
                      }, candidate.id),
                      candidate.name && candidate.name !== candidate.id
                        ? React.createElement('span', {
                          style: {
                            fontSize: 12, minWidth: 0, flex: 1, color: 'var(--dsw-alias-label-tertiary)',
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          },
                          title: candidate.name,
                        }, candidate.name)
                        : null,
                      already
                        ? React.createElement('span', {
                          style: { marginLeft: 'auto', flex: 'none', fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' },
                        }, t('fetchAlreadyAdded'))
                        : null,
                    )
                  }))
              )
              : null,
          ),
        ),
        React.createElement('div', { style: { ...css.row, justifyContent: 'flex-end' } },
          React.createElement('button', { type: 'button', className: 'dsh-igl-btn', onClick: cancelForm }, t('cancel')),
          React.createElement('button', {
            type: 'button', className: 'dsh-igl-primary', disabled: busy || discovering,
            onClick: () => onSave(value),
          }, t('save')),
        ),
      )
    }

    // ---------------------------------------------------------------- studio panel

    /** True when a drag carries real files (not just text or a link). */
    function carriesFiles(event) {
      const types = event?.dataTransfer?.types
      return types !== undefined && types !== null && Array.from(types).includes('Files')
    }

    function StudioBody(props) {
      const t = props.t ?? translateFactory(en)
      const { ctx, rpc, sessionId, liteForm, useSessions } = props
      const [store, updateStore] = useSessionStore(sessionId)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState('')
      const [prompt, setPrompt] = React.useState(store.prompt)
      const [refsFocus, setRefsFocus] = React.useState(false)
      const [dragging, setDragging] = React.useState(false)
      // The refs the uploader reads at *execution* time (a render-time count
      // goes stale between two quick pastes), the queue that keeps uploads
      // serialized, and the controller of the run in flight for cancellation.
      const refsRef = React.useRef(store.refs)
      const uploadChain = React.useRef(Promise.resolve())
      const abortRef = React.useRef(null)
      React.useEffect(() => { refsRef.current = store.refs }, [store.refs])
      // Leaving the panel aborts the run: it used to keep generating (and
      // billing) after the tab was closed.
      React.useEffect(() => () => { abortRef.current?.abort() }, [])

      const liteSnap = useSnapshot(liteForm)

      React.useEffect(() => { setPrompt(store.prompt) }, [store.prompt])

      const sessionsUse = typeof useSessions === 'function' ? useSessions : undefined
      const cwd = sessionsUse ? sessionsUse((all) => all.byId?.[sessionId]?.cwd) : undefined

      const providers = Array.isArray(liteSnap.value?.providers) ? liteSnap.value.providers : []
      const options = React.useMemo(() => modelOptionsFrom(providers), [providers])
      const active = liteSnap.value?.active
      const activeAspect = typeof liteSnap.value?.activeAspect === 'string' && liteSnap.value.activeAspect
        ? liteSnap.value.activeAspect : ASPECTS[0]
      const hasActive = activeLooksComplete(active)
      const choice = activeChoiceFor(active, options)

      const keyStates = useKeyStates(ctx, [active?.apiKeyEnv])

      const load = React.useCallback(
        (image) => createImageLoader(ctx, rpc, sessionId)(image, cwd),
        [ctx, rpc, sessionId, cwd],
      )

      async function pickModel(value) {
        const option = options.find((row) => row.value === value)
        if (!option) return
        const provider = providers.find((p) => p.id === option.providerId)
        try {
          const applied = await liteForm.mutate([{
            op: 'set',
            path: ['active'],
            value: {
              ...buildActiveFromOption({ ...option, baseUrl: provider?.baseUrl, apiKeyEnv: provider?.apiKeyEnv }),
            },
          }])
          if (applied === false) setError(t('saveFailed'))
        } catch (error) { setError(`${t('saveFailed')} ${error?.message ?? String(error)}`) }
      }

      async function pickAspect(value) {
        try {
          const applied = await liteForm.mutate([{ op: 'set', path: ['activeAspect'], value }])
          if (applied === false) setError(t('saveFailed'))
        } catch (error) { setError(`${t('saveFailed')} ${error?.message ?? String(error)}`) }
      }

      function addFiles(fileList) {
        const files = Array.from(fileList ?? []).filter((f) => /^image\/(png|jpe?g|webp|gif)$/i.test(f.type))
        if (files.length === 0) return Promise.resolve()
        // Serialize every upload. Two quick pastes used to read the same
        // render-time ref count, both pass the room check and upload twice —
        // the second batch then losing to a silent `.slice(0, MAX_REFS)`.
        const next = uploadChain.current.then(() => uploadFiles(files), () => uploadFiles(files))
        uploadChain.current = next.catch(() => {})
        return next
      }

      async function uploadFiles(files) {
        const base = refsRef.current
        const room = MAX_REFS - base.length
        if (room <= 0) { setError(t('refsFull')); return }
        const accepted = files.slice(0, room)
        const skipped = files.length - accepted.length
        // Everything that can fail sits inside one try: the FileReader awaits
        // used to sit outside it, so an unreadable file rejected the whole call
        // and every caller (paste, drop, file input) dropped it unhandled.
        try {
          const items = []
          for (const file of accepted) {
            const data = await new Promise((resolveData, rejectData) => {
              const reader = new FileReader()
              reader.onload = () => resolveData(String(reader.result).split(',', 2)[1] ?? '')
              reader.onerror = () => rejectData(new Error(reader.error?.message ?? `cannot read ${file.name}`))
              reader.readAsDataURL(file)
            })
            items.push({ data, mediaType: file.type === 'image/jpg' ? 'image/jpeg' : file.type, name: file.name })
          }
          const value = await rpcCall(rpc, 'admitImages', { items })
          const fresh = value.refs.filter((ref) => !base.some((r) => r.attachmentId === ref.attachmentId))
          const merged = [...base, ...fresh].slice(0, MAX_REFS)
          refsRef.current = merged
          if (fresh.length > 0) updateStore((prev) => ({
            ...prev,
            refs: [...prev.refs, ...fresh.filter((ref) => !prev.refs.some((r) => r.attachmentId === ref.attachmentId))].slice(0, MAX_REFS),
          }))
          // Never drop the overflow on the floor: say what actually landed.
          if (skipped > 0 || base.length + fresh.length > MAX_REFS) setError(t('refsPartial'))
          else setError('')
        } catch (err) {
          setError(`${t('uploadFailed')} ${err?.message ?? ''}`)
        }
      }

      function useThis(ref) {
        updateStore((prev) => {
          const rest = prev.refs.filter((r) => r.attachmentId !== ref.attachmentId)
          return { ...prev, refs: [ref, ...rest].slice(0, MAX_REFS) }
        })
        setError('')
      }

      function removeRef(ref) {
        updateStore((prev) => ({ ...prev, refs: prev.refs.filter((r) => r.attachmentId !== ref.attachmentId) }))
      }

      async function generate() {
        const text = prompt.trim()
        if (!text || busy) return
        const controller = new AbortController()
        abortRef.current = controller
        setBusy(true)
        setError('')
        try {
          const value = await rpcCall(rpc, 'generate', {
            cwd,
            aspect: activeAspect,
            prompt: text,
            ...store.refs.length > 0 ? { refs: store.refs } : {},
          }, controller.signal)
          if (controller.signal.aborted) return
          updateStore((prev) => ({
            ...prev,
            prompt: text,
            recent: [{
              images: value.images ?? [],
              paths: value.paths ?? [],
              provider: value.provider,
              model: value.model,
              aspect: value.aspect,
              at: Date.now(),
            }, ...prev.recent].slice(0, 12),
          }))
        } catch (err) {
          if (controller.signal.aborted || err?.name === 'AbortError') setError(t('cancelled'))
          else setError(`${t('errorPrefix')}: ${err?.message ?? err}`)
        } finally {
          if (abortRef.current === controller) abortRef.current = null
          setBusy(false)
        }
      }

      function cancelGenerate() {
        abortRef.current?.abort()
      }

      const canGenerate = hasActive && !!cwd && prompt.trim().length > 0 && !busy
      const nothingToClear = store.refs.length === 0 && prompt.trim().length === 0 && store.recent.length === 0
      // Start over: references, prompt, results — the model and aspect stay.
      const clearPanel = () => {
        updateStore({ refs: [], prompt: '', recent: [] })
        setPrompt('')
        setError('')
      }

      // A dropped file must never reach the browser's default handler: that
      // navigates the whole GUI to file:// and takes the live session with it.
      // Root-level, so every child (refs box, prompt, results) is covered.
      const dragHandlers = {
        onDragOver: (event) => {
          if (!carriesFiles(event)) return
          event.preventDefault()
          try { event.dataTransfer.dropEffect = 'copy' } catch {}
          if (!dragging) setDragging(true)
        },
        onDragLeave: (event) => {
          const next = event.relatedTarget
          if (typeof next === 'object' && next !== null && event.currentTarget.contains(next)) return
          setDragging(false)
        },
        onDrop: (event) => {
          setDragging(false)
          if (!carriesFiles(event)) return
          event.preventDefault()
          void addFiles(event.dataTransfer.files)
        },
      }

      return React.createElement('div', { style: css.panel, ...dragHandlers, onPaste: (event) => {
        const files = Array.from(event.clipboardData?.items ?? [])
          .map((item) => item.getAsFile())
          .filter((f) => f !== null)
        if (files.length > 0) { event.preventDefault(); void addFiles(files) }
      } },
        // Clear — top-right, red, disabled while a generation runs or when idle.
        React.createElement('div', { style: css.topbar },
          React.createElement('button', {
            type: 'button',
            className: 'dsh-igl-btn',
            style: { ...css.danger, ...(busy || nothingToClear ? css.idle : null) },
            'aria-label': t('clear'),
            title: t('clearHint'),
            disabled: busy || nothingToClear,
            onClick: clearPanel,
          }, t('clear')),
        ),
        // Model
        React.createElement('div', { style: css.section },
          React.createElement('p', { style: css.heading }, t('model')),
          options.length === 0
            ? React.createElement('p', { className: 'dsh-igl-empty' }, t('libEmpty'))
            : React.createElement('select', {
              className: 'dsh-igl-select', style: { maxWidth: '100%' },
              value: choice,
              disabled: liteSnap.status !== 'ready',
              'aria-label': t('model'),
              onChange: (event) => pickModel(event.target.value),
            },
              options.length > 0 ? React.createElement('option', { value: '', disabled: true }, t('modelPlaceholder')) : null,
              options.map((o) => React.createElement('option', { key: o.value, value: o.value }, o.label))),
          !hasActive ? React.createElement('p', { style: css.hint }, t('noActive')) : null,
          hasActive && keyStates[active?.apiKeyEnv] === false ? React.createElement('p', { style: css.error }, t('keyUnset')) : null,
          hasActive && keyStates[active?.apiKeyEnv] === true ? React.createElement('span', { style: { ...css.hint, alignSelf: 'flex-start' } }, t('keyConfigured')) : null,
        ),
        // Aspect
        React.createElement('div', { style: css.row },
          React.createElement('span', { style: css.label }, t('aspect')),
          React.createElement('select', {
            className: 'dsh-igl-select', style: { flex: 1, minWidth: 0 },
            value: activeAspect,
            disabled: liteSnap.status !== 'ready',
            'aria-label': t('aspect'),
            onChange: (event) => pickAspect(event.target.value),
          }, ASPECTS.map((a) => React.createElement('option', { key: a, value: a }, a))),
        ),
        // References — clicking this box selects it, so paste has a visible target.
        React.createElement('div', { style: css.section },
          React.createElement('p', { style: css.heading }, `${t('refs')} (${store.refs.length}/${MAX_REFS})`),
          React.createElement('div', {
            className: 'dsh-igl-drop',
            tabIndex: 0,
            role: 'group',
            'aria-label': t('refs'),
            'aria-describedby': 'dsh-igl-refs-hint',
            style: { ...css.drop, ...((refsFocus || dragging) ? css.dropActive : null) },
            onFocus: () => setRefsFocus(true),
            onBlur: () => setRefsFocus(false),
            onClick: () => setRefsFocus(true),
            onPaste: (event) => {
              const files = Array.from(event.clipboardData?.items ?? [])
                .map((item) => item.getAsFile())
                .filter((f) => f !== null)
              // The panel root listens for the same paste; without this the box
              // uploads every image twice (two attachments, two ref slots).
              if (files.length > 0) { event.preventDefault(); event.stopPropagation(); void addFiles(files) }
            },
          },
            store.refs.length === 0
              ? React.createElement('p', { className: 'dsh-igl-empty', style: { margin: 0 } }, t('refsEmpty'))
              : React.createElement('div', { style: css.grid },
                store.refs.map((ref) => React.createElement('div', { key: ref.attachmentId, style: { position: 'relative' } },
                  React.createElement(ImageTile, { image: { attachment: ref }, load, t }),
                  React.createElement('button', {
                    type: 'button', className: 'dsh-igl-icon',
                    style: {
                      position: 'absolute', top: 2, right: 2,
                      background: 'var(--dsw-alias-bg-module-platform)',
                    },
                    'aria-label': t('removeRef'),
                    onClick: () => removeRef(ref),
                  }, React.createElement(IconTrash, { size: 12 })),
                ))),
          ),
          React.createElement('div', { style: css.row },
            React.createElement('label', { className: 'dsh-igl-btn', style: { cursor: 'pointer' } },
              t('upload'),
              React.createElement('input', {
                type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: true,
                style: { display: 'none' },
                onChange: (event) => { addFiles(event.target.files); event.target.value = '' },
              })),
            React.createElement('span', { id: 'dsh-igl-refs-hint', style: { ...css.hint, ...(refsFocus ? css.hintActive : null) } },
              refsFocus ? t('refsSelected') : t('paste')),
          ),
        ),
        // Prompt + generate
        React.createElement('div', { style: css.section },
          React.createElement('label', { style: { ...css.label, display: 'block' } }, t('prompt')),
          React.createElement('input', {
            className: 'dsh-igl-input', value: prompt, placeholder: t('promptPlaceholder'),
            onChange: (event) => setPrompt(event.target.value),
            'aria-label': t('prompt'),
          }),
          error ? React.createElement('p', { style: css.error, role: 'alert' }, error) : null,
          !cwd ? React.createElement('p', { style: css.hint }, t('noCwd')) : null,
          React.createElement('div', { style: { ...css.row, gap: 8 } },
            React.createElement('button', {
              type: 'button', className: 'dsh-igl-primary', disabled: !canGenerate, onClick: generate,
            }, busy ? t('generating') : t('generate')),
            busy ? React.createElement('button', {
              type: 'button', className: 'dsh-igl-btn', onClick: cancelGenerate,
            }, t('cancel')) : null,
          ),
        ),
        // Results
        React.createElement('div', { style: css.section },
          React.createElement('p', { style: css.heading }, t('results')),
          store.recent.length === 0
            ? React.createElement('p', { className: 'dsh-igl-empty' }, t('resultsEmpty'))
            : store.recent.map((result, index) => React.createElement('div', { key: index, style: css.resultCard },
              result.images.length > 0
                ? React.createElement('div', { style: css.grid },
                  result.images.map((ref, i) => React.createElement(ImageTile, {
                    key: ref.attachmentId ?? i,
                    image: { attachment: ref },
                    load,
                    t,
                    onUse: () => useThis(ref),
                  })))
                : React.createElement('p', { style: css.hint }, (result.paths ?? []).join(', ')),
              React.createElement('span', { style: css.hint },
                `${result.provider ?? '—'} / ${result.model ?? '—'} · ${result.aspect ?? '—'}`),
            )),
        ),
      )
    }

    function StudioTitle(props) {
      const t = props.t ?? translateFactory(en)
      return React.createElement(React.Fragment, null,
        React.createElement(IconSparkle, { size: 16 }),
        React.createElement('span', { style: { fontSize: 13, lineHeight: '20px' } }, t('title')),
      )
    }

    function CornerButton(props) {
      const t = props.t ?? translateFactory(en)
      return React.createElement('button', {
        type: 'button',
        className: 'dsh-igl-corner',
        title: t('cornerTooltip'),
        'aria-label': t('cornerTooltip'),
        onClick: props.openStudio,
      }, React.createElement(IconSparkle, { size: 16 }))
    }

    // ---------------------------------------------------------------- configForms

    /**
     * Guard against runtimes without the configuration forms service:
     * an inert scope keeps the panel mounted (read-only, nothing to pick).
     */
    function formScope(form) {
      if (!form || typeof form.getSnapshot !== 'function' || typeof form.mutate !== 'function') {
        return {
          getSnapshot: () => ({ status: 'unavailable', value: undefined, writable: false, revision: undefined }),
          subscribe: () => () => {},
          mutate: () => Promise.resolve(false),
        }
      }
      return form
    }

    // ---------------------------------------------------------------- inject + apply

    // 'settingsScope' was removed in DSH 0.1.7 (replaced by 'configForms').
    const inject = [
      'slots',
      'locale',
      'sidebarRight',
      'sidebarRightTabs',
      'connection',
      'remote',
      'remote.credentials',
      'configForms',
      'uiConversation',
      'sessions',
    ]

    /**
     * Run one registration on its own. The web shell turns any throw inside a
     * client entry into "entry did not activate" and refuses to boot the whole
     * UI, so a seat another plugin already owns (or one this DSH build no
     * longer declares) must only cost that one capability, never the entry.
     */
    const softly = (label, run) => {
      try {
        return run()
      } catch (error) {
        try {
          console.warn(`dsh-image-lite: ${label} unavailable`, error)
        } catch {}
        return undefined
      }
    }

    function apply(ctx) {
      softly('studio styles', ensurePanelCss)
      const t = ctx.locale.bind(LOCALE_NS)
      const lite = formScope(ctx.get('configForms')?.get?.(ENTRY_NS) ?? ctx.configForms?.get?.(ENTRY_NS))

      softly('copy dictionaries', () => ctx.effect(
        () => ctx.locale.register(LOCALE_NS, { zh, en }),
        'dsh-image-lite: copy dictionaries',
      ))

      // 1-4. The sidebar studio, behind one reactive gate: the switch in the
      //      settings card hides (and restores) the tab type, its guide entry,
      //      the pane body and the header button without a window reload.
      softly('sidebar studio', () => ctx.effect(() => {
        let disposers = []
        const release = () => {
          for (const dispose of disposers) { try { dispose() } catch {} }
          disposers = []
        }
        const mount = () => {
          if (!sidebarStudioEnabled(lite)) return
          const register = (run) => {
            try { disposers.push(run()) } catch (error) {
              try { console.warn('dsh-image-lite: a studio seat failed to register', error) } catch {}
            }
          }
          // The tab type.
          register(() => ctx.sidebarRightTabs.register({
            id: TAB_ID,
            kind: TAB_KIND,
            title: () => t('title'),
            guide: [{
              id: TAB_ID,
              order: 30,
              title: () => t('guideTitle'),
              description: () => t('guideDescription'),
              icon: StudioArtwork,
            }],
            keepMounted: true,
          }))
          // The pane body (owner props come from the framework).
          register(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
            name: 'sidebar.right.pane.tab',
            key: TAB_ID,
            locale: LOCALE_NS,
            inject: (sessionId) => ({
              sessionId,
              ctx,
              rpc: ctx.get('connection')?.rpc ?? ctx.connection?.rpc,
              liteForm: lite,
            }),
          }, StudioBody)))
          // The chip title.
          register(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
            name: 'sidebar.right.pane.tab.title',
            key: TAB_ID,
            locale: LOCALE_NS,
          }, StudioTitle)))
          // The header entry. `conversation.session.header.corner` is a single slot
          // already claimed by the sidebar's expand button, so ours lives in the
          // neighbouring list seat, which accepts any number of buttons.
          register(() => ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
            name: 'conversation.session.header.utilities',
            id: TAB_ID,
            order: 40,
            locale: LOCALE_NS,
            inject: () => ({
              openStudio: () => {
                const controller = ctx.get('sidebarRight') ?? ctx.sidebarRight
                controller?.openTab?.(TAB_KIND)
              },
            }),
          }, CornerButton)))
        }
        // Re-mount only when the gate actually flips. `lite.subscribe` fires on
        // every config write — including the panel's own model and aspect
        // pickers (1382/1394) — and releasing the pane registration on those
        // unmounts StudioBody, throwing away a half-typed prompt and resetting
        // `busy`, which lets a second generate fire while the first still runs.
        let mountedEnabled = sidebarStudioEnabled(lite)
        const sync = () => {
          const enabled = sidebarStudioEnabled(lite)
          if (enabled === mountedEnabled) return
          mountedEnabled = enabled
          release()
          mount()
        }
        if (mountedEnabled) mount()
        const stop = typeof lite.subscribe === 'function' ? lite.subscribe(sync) : undefined
        return () => { try { stop?.() } catch {} release() }
      }, 'dsh-image-lite: sidebar studio'))

      // 5. The settings card (model library + quick config, our entry only).
      softly('settings card', () => ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config',
        key: TAB_ID,
        locale: LOCALE_NS,
        inject: () => ({
          ctx,
          liteForm: lite,
        }),
      }, LiteBundleCard)), 'dsh-image-lite: settings card'))

      // 6. The toolview for image_generate_lite.
      const rpc = ctx.get('connection')?.rpc ?? ctx.connection?.rpc
      if (rpc) {
        softly('toolview', () => ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
          name: 'tool.call.toolview',
          key: TOOL_NAME,
          locale: LOCALE_NS,
          inject: (sessionId) => ({
            sessionId,
            ctx,
            rpc,
          }),
        }, LiteToolview)), 'dsh-image-lite: toolview'))
      }
    }

    exports.apply = apply
    exports.inject = inject
    // Pure helpers and the folder field exposed for Node-side tests.
    exports.lib = {
      OutputDirField,
      ensurePanelCss,
      emptyActiveValue,
      activeLooksComplete,
      providerOptions,
      modelOptionsFrom,
      buildActiveFromOption,
      activeChoiceFor,
      syncActiveWithProviders,
      parseModelLines,
      normalizeModelRows,
      discoveryPayloadFor,
      mergeDiscoveredModels,
      slugForProvider,
      draftFromProvider,
      providerFromDraft,
      maskSecret,
      credentialNameFor,
      looksLikeCredentialName,
      API_FORMATS,
      MODEL_LIST_FORMATS,
      ASPECTS,
      SUPPORTED_FORMAT,
      MAX_REFS,
    }
    return module.exports
  },
})
