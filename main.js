const { getLanguage, moment, Plugin, Notice, PluginSettingTab, Setting, FuzzySuggestModal, Modal, Platform } = require('obsidian');

// 调试开关：设为 true 时在控制台输出详细日志
const DEBUG = false;
function debugLog(...args) {
  if (DEBUG) console.debug(...args);
}

// Keep the upstream single-file installation. Only labels are translated.
// Each entry contains Simplified Chinese, English and Japanese, in that order.
const messages = {
  activeCommand: ["预览当前笔记的操作", "Preview actions for the active note", "今のノートの移動先を確認"],
  allCommand: ["预览扫描范围内的操作", "Preview actions for notes in scope", "対象ノートの移動先をまとめて確認"],
  activeHelp: ["先预览，确认后才会执行。", "Review the proposed action before applying it.", "移動先やコピー先を見てから実行できます。"],
  allHelp: ["按扫描范围预览。文件夹移动需单独确认。", "Preview matching notes. Review folder moves individually.", "対象ノートを調べます。フォルダの移動は1件ずつ確認してください。"],
  scanAll: ["批量预览", "Preview all", "まとめて確認"],
  preview: ["预览", "Preview", "確認する"],
  review: ["操作预览", "Review actions", "移動先とコピー先の確認"],
  summary: ["已检查 {0} 个笔记，可执行 {1} 项，跳过 {2} 项。", "Checked {0} notes. Ready: {1}. Skipped: {2}.", "{0}件を確認しました。実行できる操作は{1}件、見送りは{2}件です。"],
  unchanged: ["尚未执行。文件名规则仅在重命名时生效。", "No changes yet. File name rules run only on rename.", "まだ変更していません。ファイル名の規則は改名時にだけ適用します。"],
  already: ["已在目标位置", "Already there", "すでに移動先にあります"],
  duplicate: ["目标重名，跳过", "Destination conflict", "同じ名前になるため見送ります"],
  singleFolder: ["请在当前笔记中单独预览文件夹移动", "Preview folder moves from the current note", "ノートを開いてフォルダ移動を個別に確認してください"],
  folderWarning: ["此操作将移动文件夹内的所有内容。", "This moves the entire folder and all its contents.", "フォルダ内のすべてのファイルが移動します。"],
  invalid: ["路径无效", "Invalid path", "この場所は指定できません"],
  ignored: ["源文件夹与排除范围重叠", "Source folder overlaps an excluded folder", "除外範囲に重なるため見送ります"],
  indexing: ["正在更新属性，请稍后重试", "Properties are updating. Try again shortly.", "プロパティの更新後にもう一度お試しください"],
  previous: ["上一页", "Previous", "前へ"],
  next: ["下一页", "Next", "次へ"],
  confirmOne: ["执行 1 项", "Apply 1 action", "1件を実行"],
  confirm: ["执行 {0} 项", "Apply {0} actions", "{0}件を実行"],
  result: ["完成 {0} 项，跳过 {1} 项，失败 {2} 项。", "Completed: {0}. Skipped: {1}. Failed: {2}.", "{0}件を実行し、{1}件を見送りました。失敗は{2}件です。"],
  editRule: ["编辑规则", "Edit rule", "規則を編集"],
  newRule: ["添加规则", "Add rule", "規則を追加"],
  watchMode: ["监控模式", "Match against", "判定の対象"],
  watchModeHelp: ["选择监控模式", "Choose a note property or the file name.", "ノートのプロパティかファイル名を選びます。"],
  propertyValue: ["监控属性值", "Property value", "プロパティの値"],
  byName: ["监控文件名", "File name", "ファイル名"],
  property: ["监控属性", "Property", "プロパティ"],
  propertyHelp: ["要监控的 frontmatter 属性名（如：tags、status、form 等）", "Property in the note’s frontmatter, such as tags or status.", "tagsやstatusなど、判定に使うプロパティ名を入力します。"],
  trigger: ["触发值", "Trigger value", "実行する値"],
  triggerHelp: ["当属性包含此值时，触发归档", "Apply the rule when the property matches this value.", "プロパティがこの値に一致すると規則を適用します。"],
  published: ["已发", "published", "公開"],
  block: ["阻止值", "Blocking value", "除外する値"],
  blockHelp: ["如果属性同时包含此值，则不移动（留空则不阻止）", "Skip the rule if this value also matches. Leave blank to ignore.", "この値にも一致したら規則を適用しません。空欄なら除外しません。"],
  pending: ["待发", "draft", "下書き"],
  pattern: ["文件名包含字符", "File name pattern", "ファイル名の条件"],
  patternHelp: ["输入文件名必须包含的字符串（不区分大小写）", "File name rules run on rename. Matching ignores case.", "改名したときに判定します。英字の大文字と小文字は区別しません。"],
  patternExample: ["例如：已发、完成、done等", "For example, done", "例　完了"],
  match: ["匹配方式", "Match type", "一致の条件"],
  exact: ["🎯 精确匹配", "Exact", "完全一致"],
  fuzzy: ["🔍 模糊匹配", "Pattern", "部分一致・正規表現"],
  target: ["目标文件夹", "Destination folder", "移動先・コピー先"],
  targetHelp: ["文件移动的目标路径", "Folder path from the vault root.", "保管庫の先頭からのフォルダ名を入力します。"],
  targetExample: ["归档/已发文章", "Archive/Published", "保管/公開"],
  pick: ["选择文件夹", "Choose folder", "フォルダを選ぶ"],
  enable: ["启用此规则", "Enable rule", "この規則を使う"],
  enableHelp: ["是否启用此规则", "Only enabled rules are applied.", "有効な規則だけを適用します。"],
  archive: ["文件夹归档模式", "Move a folder", "フォルダごと移動"],
  archiveHelp: ["勾选时归档指定的整个文件夹，不勾选时只归档单个文件", "Move the entire source folder, including every file inside.", "移動元フォルダの中身をすべて移動します。"],
  source: ["源文件夹", "Source folder", "移動元フォルダ"],
  sourceHelp: ["选择要归档的源文件夹路径", "Leave blank to move the folder containing the note.", "空欄ならノートが入っているフォルダを移動します。"],
  sourceExample: ["选择要归档的源文件夹", "Choose a folder to move", "移動するフォルダを選ぶ"],
  copyMode: ["复制模式", "Copy note", "ノートをコピー"],
  copyHelp: ["勾选时复制文件到目标文件夹（保留原文件），不勾选时移动文件到目标文件夹", "Keep the original note. Turn off to move it instead.", "元のノートを残します。オフにすると移動します。"],
  cancel: ["取消", "Cancel", "キャンセル"],
  save: ["保存", "Save", "保存"],
  noActive: ["没有活动的文件", "Open a note first.", "ノートが開かれていません。"],
  root: ["文件在根目录中，无法归档文件夹", "The vault root cannot be moved.", "保管庫の最上位フォルダは移動できません。"],
  general: ["全局配置", "General", "全体の設定"],
  watch: ["监控文件夹", "Watched folder", "対象フォルダ"],
  watchHelp: ["监控的文件夹路径（留空则监控整个仓库）", "Include subfolders. Leave blank for the entire vault.", "下の階層も対象です。空欄なら保管庫全体を対象にします。"],
  optional: ["留空则忽略", "Optional", "省略可"],
  keywords: ["监控关键词", "File name keywords", "ファイル名のキーワード"],
  keywordsHelp: ["文件名包含的关键词（多个用逗号分隔）", "Match any of these comma-separated keywords.", "半角コンマで区切ります。どれかを含むファイルが対象です。"],
  delay: ["延迟时间", "Delay", "待ち時間"],
  delayHelp: ["文件修改后延迟多久执行检查", "Wait this long before checking edited notes.", "編集してから判定するまでの時間です。"],
  ms: ["毫秒 (ms)", "Milliseconds", "ミリ秒"],
  seconds: ["秒 (s)", "Seconds", "秒"],
  minutes: ["分钟 (min)", "Minutes", "分"],
  scan: ["扫描文件夹", "Manual scan folder", "手動で調べるフォルダ"],
  scanHelp: ["手动触发\"检查所有文件\"时扫描的文件夹（留空则扫描整个仓库）", "Limit a manual scan to this folder and its subfolders. The other filters still apply.", "一括操作の対象をこのフォルダ以下に絞ります。ほかの絞り込み条件も適用します。"],
  entire: ["留空则扫描整个仓库", "Entire vault", "保管庫全体"],
  priority: ["执行优先级模式", "Rule priority", "規則の優先順"],
  priorityHelp: ["当文件匹配多个规则时，决定哪个规则优先执行", "Only the first matching rule runs.", "複数の規則に一致したときは最初の1件だけ適用します。"],
  byRule: ["📋 按规则顺序", "Rule order", "規則の順"],
  byProperty: ["📝 按属性值顺序", "Property order", "プロパティの記載順"],
  auto: ["实时监控归档", "Automatic processing", "自動処理"],
  autoHelp: ["开启时自动触发，关闭时只能手动触发", "Turn off to use manual commands only.", "オフにすると手動でのみ実行できます。"],
  on: ["实时监控已开启", "Automatic processing enabled.", "自動処理を有効にしました。"],
  off: ["实时监控已关闭", "Automatic processing disabled.", "自動処理を無効にしました。"],
  rules: ["规则列表", "Rules", "規則一覧"],
  add: ["+ 添加新规则", "Add rule", "規則を追加"],
  empty: ["暂无规则，请添加新规则", "No rules yet. Add a rule to get started.", "規則を追加するとここに表示されます。"],
  enabled: ["启用", "Enabled", "有効"],
  watchType: ["监控", "Match", "対象"],
  condition: ["触发条件", "Condition", "条件"],
  mode: ["模式", "Action", "動作"],
  actions: ["操作", "Controls", "操作"],
  filename: ["📄 文件名", "File name", "ファイル名"],
  field: ["🏷️ 属性", "Property", "プロパティ"],
  partial: ["🔍 模糊", "Pattern", "部分一致"],
  equal: ["🎯 精确", "Exact", "完全一致"],
  folder: ["📁 文件夹", "Move folder", "フォルダ移動"],
  copy: ["📋 复制", "Copy", "コピー"],
  move: ["➡️ 移动", "Move", "移動"],
  deleteSelected: ["🗑️ 删除选中", "Delete selected", "選択分を削除"],
  disableSelected: ["⏸️ 禁用选中", "Disable selected", "選択分を無効化"],
  enableSelected: ["▶️ 启用选中", "Enable selected", "選択分を有効化"],
  manual: ["手动操作", "Manual actions", "手動操作"],
  current: ["测试当前文件", "Current note", "今のノート"],
  all: ["检查所有文件", "All notes in scope", "対象ノートすべて"],
  author: ["作者", "Original author", "原作者"],
  selectDelete: ["请先选择要删除的规则", "Select rules to delete.", "削除する規則を選んでください。"],
  deleted: ["已删除选中的规则", "Selected rules deleted.", "選んだ規則を削除しました。"],
  selectRules: ["请先选择要操作的规则", "Select one or more rules.", "規則を選んでください。"],
  reordered: ["规则顺序已更新", "Rule order updated.", "規則の順番を変更しました。"],
  nameMatch: ["模糊匹配不区分大小写，支持正则表达式。精确匹配不含扩展名。", "Patterns include the extension and support regular expressions. Exact matches omit the extension.", "部分一致は拡張子を含み、正規表現も使えます。完全一致は拡張子を除いて判定します。"],
  valueMatch: ["模糊匹配不区分大小写，支持正则表达式。精确匹配区分大小写。", "Patterns ignore case and support regular expressions. Exact matches are case sensitive.", "部分一致は大文字と小文字を区別せず、正規表現も使えます。完全一致は大文字と小文字を区別します。"],
  exists: ["目标位置已有「{0}」", "“{0}” already exists at the destination.", "同じ名前の「{0}」がすでにあります。"],
  archived: ["已移动文件夹「{0}」", "Moved folder “{0}”.", "フォルダ「{0}」を移動しました。"],
  folderError: ["文件夹移动失败。{0}", "Could not move folder. {0}", "フォルダを移動できませんでした。{0}"],
  copied: ["已复制「{0}」", "Copied “{0}”.", "「{0}」をコピーしました。"],
  copyError: ["复制失败。{0}", "Could not copy the note. {0}", "コピーできませんでした。{0}"],
  moved: ["已移动「{0}」", "Moved “{0}”.", "「{0}」を移動しました。"],
  moveError: ["移动失败。{0}", "Could not move the note. {0}", "移動できませんでした。{0}"],
  title: ["自动移动文件插件设置 v{0}", "Auto Move File v{0}", "Auto Move File v{0}"],
  order: ["优先级为{0}。", "Priority set to {0}.", "優先順を「{0}」にしました。"],
  selected: ["已选中 {0} 个规则", "Selected rules: {0}", "選択中の規則は{0}件です。"],
  disabledRules: ["已禁用选中的规则", "Selected rules disabled.", "選んだ規則を無効にしました。"],
  enabledRules: ["已启用选中的规则", "Selected rules enabled.", "選んだ規則を有効にしました。"],
  raise: ["上移", "Move up", "上へ"],
  lower: ["下移", "Move down", "下へ"],
  remove: ["删除规则", "Delete rule", "規則を削除"],
  select: ["选择规则 {0}", "Select rule {0}", "規則{0}を選択"],
  inactive: ["未启用", "Disabled", "無効"],
  formatted: ["{0}（{1}）", "{0} · {1}", "{0}・{1}"],
};

function languageIndex() {
  const locale = (typeof getLanguage === 'function' && getLanguage()) ||
    (typeof document !== 'undefined' && document.documentElement?.lang) ||
    moment?.locale?.() || (typeof navigator !== 'undefined' && navigator.language) || 'en';
  const language = String(locale).toLowerCase().split(/[-_]/)[0];
  return language === 'zh' ? 0 : language === 'ja' ? 2 : 1;
}

function t(key, ...args) {
  const message = messages[key][languageIndex()];
  return args.length ? message.replace(/\{(\d+)\}/g, (_, i) => String(args[i])) : message;
}

// 默认配置
const DEFAULT_SETTINGS = {
  // 全局过滤（所有规则都要满足）
  watchFolder: '',      // 监控的文件夹（留空=整个仓库）
  ignoreFolders: [],
  keywords: '',         // 文件名关键词（留空=不过滤）
  delayTime: 2000,      // 延迟执行时间（毫秒）
  delayTimeUnit: 'ms',  // 延迟时间单位：ms, s, min
  scanFolder: '',       // 手动扫描的文件夹（留空=整个仓库）
  priorityMode: 'rule', // 优先级模式：'rule'=按规则顺序, 'property'=按属性值顺序
  realTimeMonitoring: true, // 实时监控归档：true=开启, false=关闭

  // 规则列表（按顺序匹配，只执行第一个）
  rules: [
    {
      id: 1,
      enabled: true,
      watchProperty: 'tags',
      triggerValue: '已发',
      targetFolder: '笔记/自媒体文章笔记',
      blockingValue: '待发',
      copyMode: false,
      watchMode: 'property',
      matchMode: 'exact',
      archiveFolder: false,
      filenamePattern: '',
      sourceFolder: ''
    }
  ]
};

// 规范化路径（处理 Windows 路径分隔符）
function normalizePath(path) {
  if (!path) return '';
  return path.replace(/\\/g, '/');
}

// 检查路径是否在指定文件夹下
function isPathInFolderPath(path, folderPath) {
  const normalizedPath = normalizePath(path);
  const normalizedFolder = normalizePath(folderPath);

  if (!normalizedFolder) {
    return true;
  }

  const cleanPath = normalizedPath.replace(/^\/+|\/+$/g, '');
  const cleanFolder = normalizedFolder.replace(/^\/+|\/+$/g, '');

  return cleanPath.startsWith(cleanFolder + '/') || cleanPath === cleanFolder;
}

// 获取规则的匹配方式（旧数据兼容：属性规则默认精确，文件名规则默认包含）
function getMatchMode(rule) {
  if (rule.matchMode === 'fuzzy' || rule.matchMode === 'exact') {
    return rule.matchMode;
  }
  return rule.watchMode === 'filename' ? 'fuzzy' : 'exact';
}

// 模糊匹配：按正则表达式匹配（不区分大小写），非法正则自动退回包含匹配
function fuzzyMatch(text, pattern) {
  const target = String(text);
  const p = String(pattern);
  try {
    return new RegExp(p, 'i').test(target);
  } catch (e) {
    return target.toLowerCase().includes(p.toLowerCase());
  }
}

// 规则编辑模态框
class RuleEditModal extends Modal {
  constructor(app, plugin, rule, onSave, isNew = !rule) {
    super(app);
    this.plugin = plugin;
    this.isNew = isNew;
    this.rule = rule;
    this.onSave = onSave;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('auto-move-file-modal');

    contentEl.createEl('h2', { text: t(this.isNew ? 'newRule' : 'editRule') });

    if (!this.rule) {
      this.rule = {
        id: Date.now(),
        enabled: true,
        watchProperty: 'tags',
        triggerValue: '',
        targetFolder: '',
        blockingValue: '',
        copyMode: false,
        watchMode: 'property',
        matchMode: 'exact',
        archiveFolder: false,
        filenamePattern: '',
        sourceFolder: ''
      };
    }

    // 监控模式
    new Setting(contentEl)
      .setName(t('watchMode'))
      .setDesc(t('watchModeHelp'))
      .addDropdown(dropdown => {
        dropdown
          .addOption('property', t('propertyValue'))
          .addOption('filename', t('byName'))
          .setValue(this.rule.watchMode || 'property')
          .onChange(value => {
            this.rule.watchMode = value;
            // 切换监控模式时重置为该模式的推荐匹配方式
            this.rule.matchMode = value === 'filename' ? 'fuzzy' : 'exact';
            this.close();
            new RuleEditModal(this.app, this.plugin, this.rule, this.onSave, this.isNew).open();
          });
      });

    // 根据监控模式显示不同的配置项
    if (this.rule.watchMode === 'property') {
      new Setting(contentEl)
        .setName(t('property'))
        .setDesc(t('propertyHelp'))
        .addText(text => {
          text
            .setPlaceholder('tags')
            .setValue(this.rule.watchProperty)
            .onChange(value => {
              this.rule.watchProperty = value.trim();
            });
        });

      new Setting(contentEl)
        .setName(t('trigger'))
        .setDesc(t('triggerHelp'))
        .addText(text => {
          text
            .setPlaceholder(t('published'))
            .setValue(this.rule.triggerValue)
            .onChange(value => {
              this.rule.triggerValue = value.trim();
            });
        });

      new Setting(contentEl)
        .setName(t('block'))
        .setDesc(t('blockHelp'))
        .addText(text => {
          text
            .setPlaceholder(t('pending'))
            .setValue(this.rule.blockingValue)
            .onChange(value => {
              this.rule.blockingValue = value.trim();
            });
        });
    } else {
      new Setting(contentEl)
        .setName(t('pattern'))
        .setDesc(t('patternHelp'))
        .addText(text => {
          text
            .setPlaceholder(t('patternExample'))
            .setValue(this.rule.filenamePattern || '')
            .onChange(value => {
              this.rule.filenamePattern = value.trim();
            });
        });
    }

    // 匹配方式（精确 / 模糊）
    const matchModeDesc = this.rule.watchMode === 'filename'
      ? t('nameMatch')
      : t('valueMatch');

    new Setting(contentEl)
      .setName(t('match'))
      .setDesc(matchModeDesc)
      .addDropdown(dropdown => {
        dropdown
          .addOption('exact', t('exact'))
          .addOption('fuzzy', t('fuzzy'))
          .setValue(getMatchMode(this.rule))
          .onChange(value => {
            this.rule.matchMode = value;
          });
      });

    // 目标文件夹
    new Setting(contentEl)
      .setName(t('target'))
      .setDesc(t('targetHelp'))
      .addText(text => {
        text
          .setPlaceholder(t('targetExample'))
          .setValue(this.rule.targetFolder)
          .onChange(value => {
            this.rule.targetFolder = value.trim();
          });
      })
      .addButton(button => {
        button
          .setButtonText(t('pick'))
          .onClick(() => {
            new FolderSuggestModal(this.app, (folder) => {
              this.rule.targetFolder = folder;
              this.close();
              new RuleEditModal(this.app, this.plugin, this.rule, this.onSave, this.isNew).open();
            }).open();
          });
      });

    // 启用状态
    new Setting(contentEl)
      .setName(t('enable'))
      .setDesc(t('enableHelp'))
      .addToggle(toggle => {
        toggle
          .setValue(this.rule.enabled)
          .onChange(value => {
            this.rule.enabled = value;
          });
      });

    // 文件夹归档模式
    new Setting(contentEl)
      .setName(t('archive'))
      .setDesc(t('archiveHelp'))
      .addToggle(toggle => {
        toggle
          .setValue(this.rule.archiveFolder || false)
          .onChange(value => {
            this.rule.archiveFolder = value;
            this.close();
            new RuleEditModal(this.app, this.plugin, this.rule, this.onSave, this.isNew).open();
          });
      });

    // 源文件夹选择（仅在文件夹归档模式下显示）
    if (this.rule.archiveFolder) {
      new Setting(contentEl)
        .setName(t('source'))
        .setDesc(t('sourceHelp'))
        .addText(text => {
          text
            .setPlaceholder(t('sourceExample'))
            .setValue(this.rule.sourceFolder || '')
            .onChange(value => {
              this.rule.sourceFolder = value.trim();
            });
        })
        .addButton(button => {
          button
            .setButtonText(t('pick'))
            .onClick(() => {
              new FolderSuggestModal(this.app, (folder) => {
                this.rule.sourceFolder = folder;
                this.close();
                new RuleEditModal(this.app, this.plugin, this.rule, this.onSave, this.isNew).open();
              }).open();
            });
        });
    }

    // 复制模式（只在文件模式下可用）
    if (!this.rule.archiveFolder) {
      new Setting(contentEl)
        .setName(t('copyMode'))
        .setDesc(t('copyHelp'))
        .addToggle(toggle => {
          toggle
            .setValue(this.rule.copyMode || false)
            .onChange(value => {
              this.rule.copyMode = value;
            });
        });
    }

    // 保存按钮
    const buttonContainer = contentEl.createDiv();
    buttonContainer.addClass('amf-actions');
    buttonContainer.style.justifyContent = 'flex-end';
    buttonContainer.style.gap = '10px';
    buttonContainer.style.marginTop = '20px';

    const cancelButton = buttonContainer.createEl('button', { text: t('cancel') });
    cancelButton.onclick = () => this.close();

    const saveButton = buttonContainer.createEl('button', { text: t('save') });
    saveButton.style.marginLeft = '10px';
    saveButton.onclick = () => {
      if (this.onSave) {
        this.onSave(this.rule);
      }
      this.close();
    };
  }

  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
}

// 文件夹选择模态框
class FolderSuggestModal extends FuzzySuggestModal {
  constructor(app, onSelect) {
    super(app);
    this.onSelect = onSelect;
  }

  getItems() {
    // 获取所有文件夹（包括空文件夹）
    const folders = [];
    
    // 递归函数来收集所有文件夹
    const collectFolders = (item) => {
      if (item.children && Array.isArray(item.children)) {
        if (item.path !== '/') {
          folders.push(item.path);
        }
        item.children.forEach(child => {
          collectFolders(child);
        });
      }
    };
    
    // 从根目录开始遍历
    const root = this.app.vault.getRoot();
    if (root && root.children) {
      root.children.forEach(child => {
        collectFolders(child);
      });
    }

    return folders.sort();
  }

  getItemText(item) {
    return item;
  }

  onChooseItem(item, evt) {
    this.onSelect(item);
  }
}

// One shared metadata listener. Never enumerate the vault during startup.
function installMonitor(plugin, notify) {
  const { vault, metadataCache, workspace } = plugin.app;
  let waiting = new WeakMap(); // file -> whether this also includes a rename
  let creating = new WeakSet();
  const timers = new Map();
  const running = new WeakMap();
  let stopped = false;
  const active = (file) => !stopped && file?.extension === 'md' && plugin.settings.realTimeMonitoring !== false &&
    !plugin.isIgnoredPath(file.path);
  const current = (file) => active(file) && vault.getAbstractFileByPath(file.path) === file;

  // Obsidian 1.15.1: cached metadata can lag a write; a matching mtime and
  // size can also mean the cache was already current, with no changed event.
  // When stamps are unavailable, rely on the public changed event.
  function freshness(file) {
    const cached = metadataCache.fileCache?.[file.path];
    const stat = file.stat;
    if (!cached || !stat || typeof cached.mtime !== 'number' || typeof cached.size !== 'number') return null;
    return cached.mtime === stat.mtime && cached.size === stat.size;
  }

  // Only use the short path for exact, ordered property rules. If the user
  // changes to other options, delegate the whole decision to the original.
  function supported(s) {
    return !s.watchFolder && !s.keywords && s.priorityMode === 'rule' && Array.isArray(s.rules) &&
      s.rules.every(r => !r.enabled || (r.watchMode === 'property' && r.matchMode === 'exact' &&
        !r.archiveFolder && !r.copyMode && !r.blockingValue && typeof r.triggerValue === 'string' &&
        typeof r.watchProperty === 'string' && typeof r.targetFolder === 'string' && r.targetFolder.length > 0));
  }

  function destination(settings, fields) {
    if (!fields) return null;
    for (const rule of settings.rules) {
      if (!rule.enabled) continue;
      const value = fields[rule.watchProperty];
      if (!value) continue;
      if (Array.isArray(value) ? value.some(v => String(v) === rule.triggerValue) :
        typeof value === 'string' && value === rule.triggerValue) return rule.targetFolder;
    }
    return null;
  }

  function cancel(file) {
    const job = timers.get(file);
    if (job) clearTimeout(job.timer);
    timers.delete(file);
    waiting.delete(file);
    creating.delete(file);
  }

  async function check(file, renamed) {
    if (!current(file)) return;
    if (freshness(file) === false) {
      waiting.set(file, renamed);
      return;
    }
    const inProgress = running.get(file);
    if (inProgress) {
      inProgress.again = true;
      inProgress.renamed ||= renamed;
      return;
    }
    const state = { again: false, renamed: false };
    running.set(file, state);
    try {
      const settings = plugin.settings;
      if (!supported(settings)) {
        await plugin.checkAndMoveFile(file, renamed, () =>
          current(file) && !waiting.has(file) && !timers.has(file) && freshness(file) !== false);
        return;
      }
      const cached = metadataCache.getFileCache(file);
      if (!cached) {
        waiting.set(file, renamed);
        return;
      }
      const target = destination(settings, cached.frontmatter);
      if (!target || file.parent?.path === target.replace(/^\/+|\/+$/g, '')) return;
      state.target = target + '/' + file.name;
      // Preserve the upstream link-aware move and conflict handling. If the
      // folder had to be created, re-check the file and rule after the await.
      await plugin.moveFile(file, target, () => current(file) && !waiting.has(file) && !timers.has(file) &&
        freshness(file) !== false &&
        supported(plugin.settings) && destination(plugin.settings, metadataCache.getFileCache(file)?.frontmatter) === target);
    } catch (error) {
      if (!stopped) notify(error);
    } finally {
      running.delete(file);
      if (state.again && !waiting.has(file) && !timers.has(file)) void check(file, state.renamed);
    }
  }

  // One pending delay per live note, preserving the first check time. A later
  // change never acts on stale properties if indexing outlasts the timer.
  function schedule(file, renamed) {
    const pending = timers.get(file);
    if (pending) {
      pending.renamed ||= renamed;
      if (!renamed) pending.indexed = false;
      return;
    }
    const job = { renamed, indexed: renamed && !waiting.has(file), timer: null };
    waiting.delete(file);
    job.timer = setTimeout(() => {
      if (timers.get(file) !== job) return;
      timers.delete(file);
      if (!current(file)) return;
      if (!job.indexed && freshness(file) !== true) {
        waiting.set(file, job.renamed);
        return;
      }
      void check(file, job.renamed);
    }, plugin.getDelayTimeInMs());
    timers.set(file, job);
  }

  plugin.registerEvent(metadataCache.on('changed', (file) => {
    const job = timers.get(file);
    if (!job && !waiting.has(file)) return;
    if (!active(file)) { cancel(file); return; }
    if (freshness(file) === false) return;
    if (job) job.indexed = true;
    if (!waiting.has(file)) return;
    const renamed = waiting.get(file);
    waiting.delete(file);
    creating.delete(file);
    if (!job) void check(file, renamed);
  }));
  plugin.registerEvent(vault.on('modify', (file) => {
    if (!active(file)) return;
    if (creating.has(file)) return; // a creation checks the first valid metadata, even in the foreground
    if (plugin.settings.rules?.some(r => r.enabled && r.watchMode === 'filename')) {
      const job = timers.get(file);
      if (job) job.indexed = false;
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      const renamed = timers.get(file)?.renamed || waiting.get(file) === true;
      cancel(file);
      if (freshness(file) === true) void check(file, renamed);
      else waiting.set(file, renamed);
    } else {
      schedule(file, waiting.get(file) === true);
    }
  }));
  plugin.registerEvent(vault.on('rename', (file) => {
    // Do not treat the plugin's own completed move as a new request.
    if (running.get(file)?.target === file.path || plugin.writes.get(file) === file.path) return;
    if (!active(file)) { cancel(file); return; }
    if (waiting.has(file)) { waiting.set(file, true); return; }
    schedule(file, true);
  }));
  plugin.registerEvent(vault.on('delete', cancel));
  workspace.onLayoutReady(() => {
    if (stopped) return;
    plugin.registerEvent(vault.on('create', (file) => {
      // Avoid triggering a folder move or a second copy just by creating a file.
      if (!active(file) || !supported(plugin.settings)) return;
      cancel(file);
      if (freshness(file) !== false && metadataCache.getFileCache(file)) void check(file, false);
      else {
        creating.add(file);
        waiting.set(file, false);
      }
    }));
  });
  function clearPending() {
    for (const job of timers.values()) clearTimeout(job.timer);
    timers.clear();
    waiting = new WeakMap();
    creating = new WeakSet();
  }
  plugin.register(() => {
    stopped = true;
    clearPending();
  });
  return { clearPending, freshness, pendingFor: file => waiting.has(file) || timers.has(file) || running.has(file),
    get pending() { return timers.size; }, get exact() { return supported(plugin.settings); } };
}

function folderPath(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const path = normalizePath(value).replace(/^\/+|\/+$/g, '');
  if (!path) return '/';
  if (path.split('/').some(part => !part || part === '.' || part === '..' || /[\0:\r\n]/.test(part))) return null;
  return path;
}

function destinationExists(vault, path) {
  return Boolean(vault.getAbstractFileByPath(path) || vault.getAbstractFileByPathInsensitive?.(path));
}

function destinationKey(path) {
  return path.normalize('NFC').toLowerCase();
}

class PreviewModal extends Modal {
  constructor(plugin, plan) {
    super(plugin.app);
    this.plugin = plugin;
    this.plan = plan;
    this.page = 0;
  }

  onOpen() {
    const { contentEl: el, plan } = this;
    el.empty();
    el.addClass('amf-preview');
    el.createEl('h2', { text: t('review') });
    el.createEl('p', { text: t('summary', plan.checked, plan.ready, plan.rows.length - plan.ready) });
    el.createEl('p', { text: t('unchanged') });
    const size = 50;
    const pages = Math.ceil(plan.rows.length / size);
    const list = el.createDiv({ cls: 'amf-list' });
    const offset = this.page * size;
    for (const row of plan.rows.slice(offset, offset + size)) {
      const entry = list.createDiv();
      entry.createEl('strong', { text: t(row.kind) });
      entry.createDiv({ text: row.from });
      if (row.to) entry.createDiv({ text: '→ ' + row.to });
      if (row.reason) entry.createDiv({ cls: 'amf-skip', text: t(row.reason) });
      else if (row.kind === 'folder') entry.createDiv({ cls: 'amf-warning', text: t('folderWarning') });
    }
    if (pages > 1) {
      const nav = el.createDiv({ cls: 'amf-actions' });
      const prev = nav.createEl('button', { text: t('previous') });
      prev.disabled = this.page === 0;
      prev.onclick = () => { this.page--; this.onOpen(); };
      nav.createSpan({ text: (this.page + 1) + ' / ' + pages });
      const next = nav.createEl('button', { text: t('next') });
      next.disabled = this.page + 1 === pages;
      next.onclick = () => { this.page++; this.onOpen(); };
    }
    const actions = el.createDiv({ cls: 'amf-actions' });
    const cancel = actions.createEl('button', { text: t('cancel') });
    cancel.onclick = () => this.close();
    if (plan.ready) {
      const confirm = actions.createEl('button', { cls: 'mod-cta', text: t(plan.ready === 1 ? 'confirmOne' : 'confirm', plan.ready) });
      confirm.onclick = () => {
        if (this.closed) return;
        confirm.disabled = true;
        this.close();
        return this.plugin.applyPlan(plan);
      };
    }
    cancel.focus();
  }

  onClose() {
    this.closed = true;
    this.contentEl.empty();
  }
}

class AutoMovePublishedArticlesPlugin extends Plugin {
  constructor(app, manifest) {
    super(app, manifest);
    this.settings = { ...DEFAULT_SETTINGS, rules: DEFAULT_SETTINGS.rules.map(rule => ({ ...rule })) };
  }

  async onload() {
    debugLog(`Auto Move File ${this.manifest.version} plugin loaded`);

    await this.loadSettings();

    this.writes = new WeakMap();
    this.targets = new Set();
    this.preparing = new Map();
    this.stopped = false;
    this.localMonitor = installMonitor(this, error => new Notice(t('moveError', error.message), 5000));

    // 添加命令
    this.addCommand({
      id: 'check-active-file',
      name: t('activeCommand'),
      callback: () => this.previewActive(),
    });

    this.addCommand({
      id: 'check-all-files',
      name: t('allCommand'),
      callback: () => {
        this.checkAllFiles();
      },
    });

    this.addSettingTab(new AutoMovePublishedArticlesSettingTab(this.app, this));
  }

  // 获取延迟时间（转换为毫秒）
  getDelayTimeInMs() {
    const value = this.settings.delayTime || 2000;
    const unit = this.settings.delayTimeUnit || 'ms';
    switch (unit) {
      case 's': return value * 1000;
      case 'min': return value * 60 * 1000;
      default: return value;
    }
  }

  isIgnoredPath(path, includeDescendants = false) {
    return Array.isArray(this.settings.ignoreFolders) && this.settings.ignoreFolders.some(folder => {
      const ignored = folderPath(folder);
      return ignored && ignored !== '/' && (isPathInFolderPath(path, ignored) ||
        (includeDescendants && isPathInFolderPath(ignored, path)));
    });
  }

  matchRule(file, isRenamed = false) {
    debugLog('=== checkAndMoveFile called ===');
    debugLog('File path:', file.path);
    debugLog('File name:', file.name);

    if (file.extension !== 'md') {
      debugLog('  -> Not a markdown file');
      return;
    }

    if (this.isIgnoredPath(file.path)) return;

    const inFolder = isPathInFolderPath(file.path, this.settings.watchFolder);
    debugLog(`  -> In watch folder: ${inFolder}`);

    let matchesKeywords = true;
    if (this.settings.keywords) {
      const keywords = this.settings.keywords.split(',').map(k => k.trim()).filter(k => k);
      matchesKeywords = keywords.some(keyword => file.name.includes(keyword));
      debugLog(`  -> Matches keywords: ${matchesKeywords}`);
    }

    const hasFolderSetting = this.settings.watchFolder && this.settings.watchFolder.trim() !== '';
    const hasKeywordsSetting = this.settings.keywords && this.settings.keywords.trim() !== '';

    let shouldMonitor = false;

    if (hasFolderSetting && hasKeywordsSetting) {
      shouldMonitor = inFolder && matchesKeywords;
    } else if (hasFolderSetting) {
      shouldMonitor = inFolder;
    } else if (hasKeywordsSetting) {
      shouldMonitor = matchesKeywords;
    } else {
      shouldMonitor = true;
    }

    debugLog(`  -> Should monitor: ${shouldMonitor}`);

    if (!shouldMonitor) {
      return;
    }

    if (!this.settings.rules || this.settings.rules.length === 0) {
      debugLog('  -> No rules defined, skipping');
      return;
    }

    let enabledRules = this.settings.rules.filter(rule => rule.enabled);
    
    if (enabledRules.length === 0) {
      debugLog('  -> No enabled rules, skipping');
      return;
    }

    // 根据优先级模式对规则进行排序
    const priorityMode = this.settings.priorityMode || 'rule';
    debugLog(`  -> Priority mode: ${priorityMode}`);

    if (priorityMode === 'property') {
      const cache = this.app.metadataCache.getFileCache(file);
      if (cache && cache.frontmatter) {
        const propertyOrder = Object.keys(cache.frontmatter);
        debugLog(`  -> Property order:`, propertyOrder);
        
        enabledRules = enabledRules.sort((a, b) => {
          if (a.watchMode === 'filename' && b.watchMode !== 'filename') return 1;
          if (b.watchMode === 'filename' && a.watchMode !== 'filename') return -1;
          
          const indexA = propertyOrder.indexOf(a.watchProperty);
          const indexB = propertyOrder.indexOf(b.watchProperty);
          
          if (indexA === -1) return 1;
          if (indexB === -1) return -1;
          
          return indexA - indexB;
        });
      }
    }

    for (const rule of enabledRules) {
      debugLog(`  -> Checking rule ${rule.id}...`);

      let matchesTrigger = false;
      let hasBlocking = false;

      if (rule.watchMode === 'filename') {
        if (!isRenamed) {
          debugLog(`  -> Filename monitoring, skipping`);
          continue;
        }
        
        const filename = file.name;
        const pattern = rule.filenamePattern;
        
        if (!pattern) {
          continue;
        }

        if (getMatchMode(rule) === 'fuzzy') {
          matchesTrigger = fuzzyMatch(filename, pattern);
        } else {
          const basename = file.basename || filename.replace(/\.[^.]+$/, '');
          matchesTrigger = basename.toLowerCase() === pattern.toLowerCase();
        }
        hasBlocking = false;
      } else {
        const cache = this.app.metadataCache.getFileCache(file);
        if (!cache || !cache.frontmatter) {
          continue;
        }

        const propertyValue = cache.frontmatter[rule.watchProperty];
        if (!propertyValue) {
          continue;
        }

        const isFuzzy = getMatchMode(rule) === 'fuzzy';

        // 把属性值统一转成字符串列表：数组逐项转换，标量按单个值处理
        let values;
        if (Array.isArray(propertyValue)) {
          values = propertyValue.map(v => String(v));
        } else if (typeof propertyValue === 'string' || isFuzzy) {
          values = [String(propertyValue)];
        } else {
          // 精确模式下仅支持字符串和数组
          continue;
        }

        if (isFuzzy) {
          matchesTrigger = values.some(v => fuzzyMatch(v, rule.triggerValue));
          hasBlocking = !!rule.blockingValue && values.some(v => fuzzyMatch(v, rule.blockingValue));
        } else {
          matchesTrigger = values.includes(rule.triggerValue);
          hasBlocking = !!rule.blockingValue && values.includes(rule.blockingValue);
        }
      }

      if (matchesTrigger && !hasBlocking) return rule;
    }
  }

  describe(file, rule) {
    const vault = this.app.vault;
    const kind = rule.archiveFolder ? 'folder' : rule.copyMode ? 'copy' : 'move';
    const row = { file, kind, path: file.path, from: file.path, source: file,
      mtime: file.stat?.mtime, size: file.stat?.size, dir: folderPath(rule.targetFolder) };
    const skip = reason => ({ ...row, reason });
    if (kind === 'folder') {
      row.from = rule.sourceFolder?.trim() ? folderPath(rule.sourceFolder) : file.parent?.path;
      if (!row.from || row.from === '/') return skip('root');
      row.source = vault.getAbstractFileByPath(row.from);
      if (!Array.isArray(row.source?.children)) return skip('invalid');
      if (this.isIgnoredPath(row.source.path, true)) return skip('ignored');
    }
    if (!row.dir) return skip('invalid');
    row.to = (row.dir === '/' ? '' : row.dir + '/') + row.source.name;
    if (row.from === row.to) return skip('already');
    if (kind === 'folder' && isPathInFolderPath(destinationKey(row.dir), destinationKey(row.from))) return skip('invalid');
    if (destinationExists(vault, row.to)) return skip('duplicate');
    const parent = vault.getAbstractFileByPath(row.dir);
    if (parent && !Array.isArray(parent.children)) return skip('invalid');
    return row;
  }

  // Commands only build a snapshot. Keep filename rules exclusive to renames.
  planActions(files, bulk) {
    const plan = { checked: 0, ready: 0, rows: [], settings: JSON.stringify(this.settings) };
    const targets = new Map();
    for (const file of files) {
      if (file.extension !== 'md' || this.isIgnoredPath(file.path) ||
          (bulk && !isPathInFolderPath(file.path, this.settings.scanFolder))) continue;
      plan.checked++;
      if (this.localMonitor.freshness(file) === false || this.localMonitor.pendingFor(file) || !this.app.metadataCache.getFileCache(file)) {
        plan.rows.push({ path: file.path, from: file.path, kind: 'current', reason: 'indexing' });
        continue;
      }
      const rule = this.matchRule(file);
      if (!rule) continue;
      const row = this.describe(file, rule);
      if (!row.reason && bulk && row.kind === 'folder') row.reason = 'singleFolder';
      if (!row.reason) {
        const key = destinationKey(row.to);
        const other = targets.get(key);
        if (other) row.reason = other.reason = 'duplicate';
        else targets.set(key, row);
      }
      plan.rows.push(row);
    }
    plan.ready = plan.rows.filter(row => !row.reason).length;
    return plan;
  }

  previewActive() {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') return new Notice(t('noActive'));
    new PreviewModal(this, this.planActions([file], false)).open();
  }

  checkAllFiles() {
    const plan = this.planActions(this.app.vault.getMarkdownFiles(), true);
    new PreviewModal(this, plan).open();
  }

  async applyPlan(plan) {
    if (plan.used || this.stopped || this.applying) return;
    plan.used = true;
    this.applying = true;
    let done = 0, failed = 0;
    try {
      for (const row of plan.rows) {
        if (row.reason) continue;
        if (this.stopped || JSON.stringify(this.settings) !== plan.settings) break;
        try {
          const valid = () => !this.stopped && JSON.stringify(this.settings) === plan.settings &&
            !this.localMonitor.pendingFor(row.file) && this.localMonitor.freshness(row.file) !== false &&
            this.sameAction(row, false);
          if (valid() && await this.perform(row, valid)) done++;
        } catch (error) {
          failed++;
          debugLog(error);
        }
      }
      if (!this.stopped) new Notice(t('result', done, plan.rows.length - done - failed, failed));
    } finally {
      this.applying = false;
    }
  }

  sameAction(row, renamed) {
    const { file, path, mtime, size } = row;
    if (file.path !== path || this.app.vault.getAbstractFileByPath(path) !== file ||
        mtime !== file.stat?.mtime || size !== file.stat?.size) return false;
    const rule = this.matchRule(file, renamed);
    if (!rule) return false;
    const next = this.describe(file, rule);
    return !next.reason && row.source === next.source && row.from === next.from &&
      row.kind === next.kind && row.to === next.to;
  }

  async checkAndMoveFile(file, renamed = false, current = () => true) {
    const rule = this.matchRule(file, renamed);
    if (!rule) return;
    const row = this.describe(file, rule);
    return this.runAutomatic(row, () => current() && this.sameAction(row, renamed));
  }

  // The exact-property monitor already selected a destination.
  async moveFile(file, targetFolder, current) {
    const row = this.describe(file, { targetFolder });
    return this.runAutomatic(row, () => current() && row.path === file.path);
  }

  async runAutomatic(row, current) {
    if (row.reason) {
      if (row.reason === 'duplicate') new Notice(t('exists', row.source.name));
      else if (row.reason !== 'already') new Notice(t(row.reason));
      return;
    }
    try {
      if (await this.perform(row, current)) {
        const key = row.kind === 'folder' ? 'archived' : row.kind === 'copy' ? 'copied' : 'moved';
        new Notice(t(key, row.source.name));
      }
    } catch (error) {
      new Notice(t(row.kind + 'Error', error.message), 5000);
    }
  }

  // Two notes may be the first to use a directory during the same sync.
  async ensureFolder(dir) {
    const { vault } = this.app;
    if (this.preparing.has(dir)) return this.preparing.get(dir);
    const job = vault.createFolder(dir).catch(error => {
      if (!Array.isArray(vault.getAbstractFileByPath(dir)?.children)) throw error;
    });
    this.preparing.set(dir, job);
    try {
      await job;
    } finally {
      this.preparing.delete(dir);
    }
  }

  // All writes, including the automatic ones, take this path. Revalidate
  // after every await before committing a copy or a link-aware move.
  async perform(row, current) {
    const { source, dir, to, kind } = row;
    const { vault, fileManager } = this.app;
    const key = destinationKey(to);
    if (this.writes.has(source) || this.targets.has(key)) return false;
    this.writes.set(source, to);
    this.targets.add(key);
    try {
      if (dir !== '/' && (this.preparing.has(dir) || !vault.getAbstractFileByPath(dir))) {
        await this.ensureFolder(dir);
        if (!current()) return false;
      }
      if (kind === 'copy') {
        const contents = await vault.read(source);
        if (!current() || destinationExists(vault, to)) return false;
        await vault.create(to, contents);
      } else {
        if (destinationExists(vault, to)) return false;
        await fileManager.renameFile(source, to);
      }
      return true;
    } finally {
      this.writes.delete(source);
      this.targets.delete(key);
    }
  }

  async loadSettings() {
    const savedSettings = await this.loadData();
    if (savedSettings) {
      this.settings = { ...DEFAULT_SETTINGS, ...savedSettings };
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  onunload() {
    this.stopped = true;
    debugLog('Auto Move File plugin unloaded');
  }
}

class AutoMovePublishedArticlesSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    this.selectedRules = new Set();
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass('auto-move-file-settings');

    containerEl.createEl('h2', { text: t('title', this.plugin.manifest.version) });

    // 全局配置
    containerEl.createEl('h3', { text: t('general') });

    // 监控文件夹
    new Setting(containerEl)
      .setName(t('watch'))
      .setDesc(t('watchHelp'))
      .addText(text => {
        text
          .setPlaceholder(t('optional'))
          .setValue(this.plugin.settings.watchFolder)
          .onChange(async (value) => {
            this.plugin.settings.watchFolder = normalizePath(value.trim());
            await this.plugin.saveSettings();
          });
      })
      .addButton(button => {
        button
          .setButtonText(t('pick'))
          .onClick(() => {
            new FolderSuggestModal(this.app, async (folder) => {
              this.plugin.settings.watchFolder = folder;
              await this.plugin.saveSettings();
              this.display();
            }).open();
          });
      });

    // 监控关键词
    new Setting(containerEl)
      .setName(t('keywords'))
      .setDesc(t('keywordsHelp'))
      .addText(text => {
        text
          .setPlaceholder(t('optional'))
          .setValue(this.plugin.settings.keywords)
          .onChange(async (value) => {
            this.plugin.settings.keywords = value;
            await this.plugin.saveSettings();
          });
      });

    // 延迟时间（数字输入 + 单位选择）
    const delayTimeSetting = new Setting(containerEl)
      .setName(t('delay'))
      .setDesc(t('delayHelp'));
    
    delayTimeSetting.addText(text => {
      text
        .setPlaceholder('2000')
        .setValue(String(this.plugin.settings.delayTime))
        .onChange(async (value) => {
          const numValue = parseInt(value, 10);
          if (!isNaN(numValue) && numValue > 0) {
            this.plugin.settings.delayTime = numValue;
            await this.plugin.saveSettings();
          }
        });
    });
    
    delayTimeSetting.addDropdown(dropdown => {
      dropdown
        .addOption('ms', t('ms'))
        .addOption('s', t('seconds'))
        .addOption('min', t('minutes'))
        .setValue(this.plugin.settings.delayTimeUnit || 'ms')
        .onChange(async (newUnit) => {
          const oldUnit = this.plugin.settings.delayTimeUnit || 'ms';
          const currentValue = this.plugin.settings.delayTime;
          
          let valueInMs = currentValue;
          if (oldUnit === 's') {
            valueInMs = currentValue * 1000;
          } else if (oldUnit === 'min') {
            valueInMs = currentValue * 60 * 1000;
          }
          
          if (newUnit === 'ms') {
            this.plugin.settings.delayTime = valueInMs;
          } else if (newUnit === 's') {
            this.plugin.settings.delayTime = Math.max(1, Math.round(valueInMs / 1000));
          } else if (newUnit === 'min') {
            this.plugin.settings.delayTime = Math.max(1, Math.round(valueInMs / 60 / 1000));
          }
          
          this.plugin.settings.delayTimeUnit = newUnit;
          await this.plugin.saveSettings();
          this.display();
        });
    });

    // 扫描文件夹
    new Setting(containerEl)
      .setName(t('scan'))
      .setDesc(t('scanHelp'))
      .addText(text => {
        text
          .setPlaceholder(t('entire'))
          .setValue(this.plugin.settings.scanFolder)
          .onChange(async (value) => {
            this.plugin.settings.scanFolder = normalizePath(value.trim());
            await this.plugin.saveSettings();
          });
      })
      .addButton(button => {
        button
          .setButtonText(t('pick'))
          .onClick(() => {
            new FolderSuggestModal(this.app, async (folder) => {
              this.plugin.settings.scanFolder = folder;
              await this.plugin.saveSettings();
              this.display();
            }).open();
          });
      });

    // 优先级模式
    new Setting(containerEl)
      .setName(t('priority'))
      .setDesc(t('priorityHelp'))
      .addDropdown(dropdown => {
        dropdown
          .addOption('rule', t('byRule'))
          .addOption('property', t('byProperty'))
          .setValue(this.plugin.settings.priorityMode || 'rule')
          .onChange(async (value) => {
            this.plugin.settings.priorityMode = value;
            await this.plugin.saveSettings();
            new Notice(t('order', value === 'rule' ? t('byRule') : t('byProperty')));
          });
      });

    // 实时监控开关
    new Setting(containerEl)
      .setName(t('auto'))
      .setDesc(t('autoHelp'))
      .addToggle(toggle => {
        toggle
          .setValue(this.plugin.settings.realTimeMonitoring !== false)
          .onChange(async (value) => {
            this.plugin.settings.realTimeMonitoring = value;
            if (!value) this.plugin.localMonitor.clearPending();
            await this.plugin.saveSettings();
            new Notice(value ? t('on') : t('off'));
          });
      });

    // 规则列表
    containerEl.createEl('hr');
    containerEl.createEl('h3', { text: t('rules') });

    const addButton = containerEl.createEl('button', { text: t('add') });
    addButton.style.marginBottom = '10px';
    addButton.onclick = () => {
      new RuleEditModal(this.app, this.plugin, null, async (rule) => {
        this.plugin.settings.rules.push(rule);
        await this.plugin.saveSettings();
        this.display();
      }).open();
    };

    if (this.plugin.settings.rules.length === 0) {
      containerEl.createDiv({ text: t('empty') });
    } else {
      const wrapper = containerEl.createDiv({ cls: 'amf-table' });
      const table = wrapper.createEl('table');
      table.addClass('rules-table');
      table.style.width = '100%';
      table.style.borderCollapse = 'collapse';

      const thead = table.createEl('thead');
      const headerRow = thead.createEl('tr');
      const headings = ['', '#', t('enabled'), t('watchType'), t('condition'), t('source'), t('target'), t('block'), t('mode'), t('actions')];
      headings.forEach(text => {
        const th = headerRow.createEl('th');
        th.textContent = text;
        th.style.padding = '8px';
        th.style.textAlign = 'left';
        th.style.borderBottom = '1px solid var(--background-modifier-border)';
      });

      const tbody = table.createEl('tbody');
      this.plugin.settings.rules.forEach((rule, index) => {
        const row = tbody.createEl('tr');
        row.style.borderBottom = '1px solid var(--background-modifier-border)';

        // 复选框
        const checkboxCell = row.createEl('td');
        checkboxCell.style.padding = '8px';
        const checkbox = checkboxCell.createEl('input');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('aria-label', t('select', index + 1));
        checkbox.checked = this.selectedRules.has(rule.id);
        checkbox.addEventListener('change', () => {
          if (checkbox.checked) {
            this.selectedRules.add(rule.id);
          } else {
            this.selectedRules.delete(rule.id);
          }
          this.updateSelectionStatus();
        });

        // 编号
        const idCell = row.createEl('td');
        idCell.textContent = index + 1;
        idCell.style.padding = '8px';

        // 启用状态
        const enabledCell = row.createEl('td');
        enabledCell.textContent = rule.enabled ? '🟢' : '⭕';
        enabledCell.setAttribute('aria-label', t(rule.enabled ? 'enabled' : 'inactive'));
        enabledCell.style.padding = '8px';

        // 监控模式
        const watchModeCell = row.createEl('td');
        watchModeCell.textContent = rule.watchMode === 'filename' ? t('filename') : t('field');
        watchModeCell.style.padding = '8px';

        // 触发条件
        const triggerCell = row.createEl('td');
        const matchModeLabel = getMatchMode(rule) === 'fuzzy' ? t('partial') : t('equal');
        triggerCell.textContent = rule.watchMode === 'filename'
          ? t('formatted', rule.filenamePattern || '-', matchModeLabel)
          : t('formatted', rule.watchProperty + '=' + rule.triggerValue, matchModeLabel);
        triggerCell.style.padding = '8px';

        // 源文件夹
        const sourceFolderCell = row.createEl('td');
        sourceFolderCell.textContent = rule.archiveFolder ? (rule.sourceFolder || '-') : '-';
        sourceFolderCell.style.padding = '8px';

        // 目标文件夹
        const targetCell = row.createEl('td');
        targetCell.textContent = rule.targetFolder;
        targetCell.style.padding = '8px';

        // 阻止值
        const blockingCell = row.createEl('td');
        blockingCell.textContent = rule.blockingValue || '-';
        blockingCell.style.padding = '8px';

        // 模式
        const modeCell = row.createEl('td');
        if (rule.archiveFolder) {
          modeCell.textContent = t('folder');
        } else if (rule.copyMode) {
          modeCell.textContent = t('copy');
        } else {
          modeCell.textContent = t('move');
        }
        modeCell.style.padding = '8px';

        // 操作按钮
        const actionsCell = row.createEl('td');
        actionsCell.style.padding = '8px';

        Array.from(row.children).forEach((cell, i) => {
          if (headings[i]) cell.setAttribute('data-label', headings[i]);
        });

        // 上移按钮
        if (index > 0) {
          const upBtn = actionsCell.createEl('button', { text: '⬆️' });
          upBtn.setAttribute('aria-label', t('raise'));
          upBtn.title = t('raise');
          upBtn.style.marginRight = '5px';
          upBtn.onclick = () => {
            this.moveRule(index, index - 1);
          };
        }

        // 下移按钮
        if (index < this.plugin.settings.rules.length - 1) {
          const downBtn = actionsCell.createEl('button', { text: '⬇️' });
          downBtn.setAttribute('aria-label', t('lower'));
          downBtn.title = t('lower');
          downBtn.style.marginRight = '5px';
          downBtn.onclick = () => {
            this.moveRule(index, index + 1);
          };
        }

        // 编辑按钮
        const editBtn = actionsCell.createEl('button', { text: '✏️' });
        editBtn.setAttribute('aria-label', t('editRule'));
        editBtn.title = t('editRule');
        editBtn.style.marginRight = '5px';
        editBtn.onclick = () => {
          new RuleEditModal(this.app, this.plugin, { ...rule }, async (updatedRule) => {
            const ruleIndex = this.plugin.settings.rules.findIndex(r => r.id === rule.id);
            if (ruleIndex !== -1) {
              this.plugin.settings.rules[ruleIndex] = updatedRule;
              await this.plugin.saveSettings();
              this.display();
            }
          }).open();
        };

        // 删除按钮
        const deleteBtn = actionsCell.createEl('button', { text: '🗑️' });
        deleteBtn.setAttribute('aria-label', t('remove'));
        deleteBtn.title = t('remove');
        deleteBtn.onclick = () => {
          this.selectedRules.delete(rule.id);
          this.plugin.settings.rules = this.plugin.settings.rules.filter(r => r.id !== rule.id);
          this.plugin.saveSettings();
          this.display();
        };
      });
    }

    // 批量操作
    if (this.plugin.settings.rules.length > 0) {
      containerEl.createEl('hr');
      const batchDiv = containerEl.createDiv();
      
      this.selectionStatus = batchDiv.createDiv();
      this.updateSelectionStatus();
      
      const buttonContainer = batchDiv.createDiv();
      buttonContainer.addClass('amf-actions');
      buttonContainer.style.gap = '10px';
      buttonContainer.style.marginTop = '10px';

      const deleteButton = buttonContainer.createEl('button', { text: t('deleteSelected') });
      deleteButton.onclick = () => this.batchDelete();

      const disableButton = buttonContainer.createEl('button', { text: t('disableSelected') });
      disableButton.onclick = () => this.batchSetEnabled(false);

      const enableButton = buttonContainer.createEl('button', { text: t('enableSelected') });
      enableButton.onclick = () => this.batchSetEnabled(true);
    }

    // 手动操作
    containerEl.createEl('hr');
    containerEl.createEl('h3', { text: t('manual') });

    new Setting(containerEl)
      .setName(t('current'))
      .setDesc(t('activeHelp'))
      .addButton(button => {
        button
          .setButtonText(t('preview'))
          .onClick(() => this.plugin.previewActive());
      });

    new Setting(containerEl)
      .setName(t('all'))
      .setDesc(t('allHelp'))
      .addButton(button => {
        button
          .setButtonText(t('scanAll'))
          .onClick(() => {
            this.plugin.checkAllFiles();
          });
      });

    // 作者信息
    containerEl.createEl('hr');
    const authorDiv = containerEl.createDiv();
    authorDiv.style.textAlign = 'center';
    authorDiv.style.padding = '20px';

    const authorTitle = authorDiv.createEl('h4');
    authorTitle.textContent = t('author');

    const authorButton = authorDiv.createEl('button');
    authorButton.textContent = '极拓工坊';
    authorButton.style.padding = '8px 24px';
    authorButton.style.fontSize = '1.1em';
    authorButton.onclick = () => {
      const url = 'https://gitapp.net';
      if (Platform.isDesktopApp) {
        const { shell } = require('electron');
        shell.openExternal(url);
      } else {
        window.open(url, '_blank');
      }
    };

    const websiteHint = authorDiv.createEl('div');
    websiteHint.textContent = 'https://gitapp.net';
    websiteHint.style.marginTop = '10px';
    websiteHint.style.color = 'var(--text-muted)';
  }

  updateSelectionStatus() {
    if (this.selectionStatus) {
      this.selectionStatus.textContent = t('selected', this.selectedRules.size);
    }
  }

  async batchDelete() {
    if (this.selectedRules.size === 0) {
      new Notice(t('selectDelete'));
      return;
    }
    this.plugin.settings.rules = this.plugin.settings.rules.filter(r => !this.selectedRules.has(r.id));
    await this.plugin.saveSettings();
    this.selectedRules.clear();
    this.display();
    new Notice(t('deleted'));
  }

  async batchSetEnabled(enabled) {
    if (this.selectedRules.size === 0) {
      new Notice(t('selectRules'));
      return;
    }
    this.plugin.settings.rules.forEach(rule => {
      if (this.selectedRules.has(rule.id)) {
        rule.enabled = enabled;
      }
    });
    await this.plugin.saveSettings();
    this.display();
    new Notice(t(enabled ? 'enabledRules' : 'disabledRules'));
  }

  async moveRule(fromIndex, toIndex) {
    const rules = this.plugin.settings.rules;
    if (fromIndex < 0 || fromIndex >= rules.length) return;
    if (toIndex < 0 || toIndex >= rules.length) return;
    
    const temp = rules[fromIndex];
    rules[fromIndex] = rules[toIndex];
    rules[toIndex] = temp;
    
    await this.plugin.saveSettings();
    this.display();
    new Notice(t('reordered'));
  }
}

module.exports = AutoMovePublishedArticlesPlugin;
// 导出内部函数供自动化测试使用（Obsidian 只使用默认导出，不影响插件运行）
module.exports.RuleEditModal = RuleEditModal;
module.exports.getMatchMode = getMatchMode;
module.exports.fuzzyMatch = fuzzyMatch;
module.exports.isPathInFolderPath = isPathInFolderPath;