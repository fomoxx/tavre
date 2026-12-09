import { storage } from './shared/index.js';

const THEME_STORAGE_KEY = 'theme';

// 主题模式
export const ThemeMode = {
  LIGHT: 'light',
  DARK: 'dark',
  AUTO: 'auto',
};

// 获取系统偏好
const getSystemPreference = () => {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? ThemeMode.DARK : ThemeMode.LIGHT;
};

// 监听系统主题变化
let mediaQuery = null;
let systemChangeHandler = null;

const subscribeSystemTheme = (callback) => {
  mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  systemChangeHandler = (e) => {
    callback(e.matches ? ThemeMode.DARK : ThemeMode.LIGHT);
  };
  mediaQuery.addEventListener('change', systemChangeHandler);
};

const unsubscribeSystemTheme = () => {
  if (mediaQuery && systemChangeHandler) {
    mediaQuery.removeEventListener('change', systemChangeHandler);
    mediaQuery = null;
    systemChangeHandler = null;
  }
};

// 应用主题到 DOM
const applyTheme = (theme) => {
  const root = document.documentElement;
  const effectiveTheme = theme === ThemeMode.AUTO ? getSystemPreference() : theme;

  if (effectiveTheme === ThemeMode.DARK) {
    root.classList.add('dark');
    root.classList.remove('light');
  } else {
    root.classList.add('light');
    root.classList.remove('dark');
  }

  // 同时设置 data-theme 属性以支持深浅色选择器
  root.setAttribute('data-theme', effectiveTheme);
};

// 主题管理器
class ThemeManager {
  constructor() {
    this.currentMode = ThemeMode.AUTO;
    this.listeners = new Set();
    this._initialized = false;
  }

  async init() {
    if (this._initialized) return;

    // 加载保存的主题设置
    const savedTheme = await storage.get(THEME_STORAGE_KEY);
    this.currentMode = savedTheme || ThemeMode.AUTO;

    // 应用主题
    applyTheme(this.currentMode);

    // 监听系统主题变化（仅在自动模式下）
    subscribeSystemTheme((systemTheme) => {
      if (this.currentMode === ThemeMode.AUTO) {
        applyTheme(ThemeMode.AUTO);
        this._notifyListeners(systemTheme);
      }
    });

    storage.subscribe(async ({ keys }) => {
      if (!keys.includes(THEME_STORAGE_KEY)) return;
      const mode = await storage.get(THEME_STORAGE_KEY);
      this.currentMode = Object.values(ThemeMode).includes(mode) ? mode : ThemeMode.AUTO;
      applyTheme(this.currentMode);
      this._notifyListeners(this.getEffectiveTheme());
    });
    this._initialized = true;
  }

  // 获取当前有效的主题（解析 auto 后的实际主题）
  getEffectiveTheme() {
    return this.currentMode === ThemeMode.AUTO ? getSystemPreference() : this.currentMode;
  }

  // 获取当前模式设置
  getMode() {
    return this.currentMode;
  }

  // 设置主题模式
  async setMode(mode) {
    if (!Object.values(ThemeMode).includes(mode)) {
      console.warn(`Invalid theme mode: ${mode}`);
      return;
    }

    this.currentMode = mode;
    await storage.set(THEME_STORAGE_KEY, mode);
    applyTheme(mode);
    this._notifyListeners(this.getEffectiveTheme());
  }

  // 切换主题（light <-> dark，跳过 auto）
  async toggle() {
    const effective = this.getEffectiveTheme();
    const newMode = effective === ThemeMode.DARK ? ThemeMode.LIGHT : ThemeMode.DARK;
    await this.setMode(newMode);
  }

  // 订阅主题变化
  subscribe(callback) {
    this.listeners.add(callback);
    // 立即触发一次回调
    callback(this.getEffectiveTheme());
    return () => {
      this.listeners.delete(callback);
    };
  }

  _notifyListeners(theme) {
    this.listeners.forEach((callback) => {
      try {
        callback(theme);
      } catch (error) {
        console.error('Theme listener error:', error);
      }
    });
  }

  // 销毁
  destroy() {
    unsubscribeSystemTheme();
    this.listeners.clear();
    this._initialized = false;
  }
}

// 单例实例
export const themeManager = new ThemeManager();
