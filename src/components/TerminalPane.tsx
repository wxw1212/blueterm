import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';
import '@xterm/xterm/css/xterm.css';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { api, decodeBase64ToBytes, encodeTextToBase64 } from '../api/tauri';
import { useAppStore } from '../store/useAppStore';

const DARK_THEME = {
  background: '#060b16',
  foreground: '#dde9ff',
  cursor: '#38bdf8',
  cursorAccent: '#060b16',
  selectionBackground: 'rgba(59, 130, 246, 0.35)',
  black: '#0f172a',
  red: '#f87171',
  green: '#34d399',
  yellow: '#fbbf24',
  blue: '#60a5fa',
  magenta: '#c084fc',
  cyan: '#38bdf8',
  white: '#e2e8f0',
  brightBlack: '#475569',
  brightRed: '#fca5a5',
  brightGreen: '#6ee7b7',
  brightYellow: '#fde047',
  brightBlue: '#93c5fd',
  brightMagenta: '#d8b4fe',
  brightCyan: '#7dd3fc',
  brightWhite: '#ffffff',
};

const LIGHT_THEME = {
  background: '#f8fbff',
  foreground: '#1e293b',
  cursor: '#2563eb',
  cursorAccent: '#f8fbff',
  selectionBackground: 'rgba(37, 99, 235, 0.25)',
  black: '#1e293b',
  red: '#dc2626',
  green: '#16a34a',
  yellow: '#a16207',
  blue: '#1d4ed8',
  magenta: '#7e22ce',
  cyan: '#0e7490',
  white: '#f1f5f9',
  brightBlack: '#64748b',
  brightRed: '#ef4444',
  brightGreen: '#22c55e',
  brightYellow: '#ca8a04',
  brightBlue: '#2563eb',
  brightMagenta: '#9333ea',
  brightCyan: '#0891b2',
  brightWhite: '#ffffff',
};

interface Props {
  terminalId: string;
  active: boolean;
  closed: boolean;
  closeReason?: string;
}

export function TerminalPane({ terminalId, active, closed, closeReason }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const searchAddonRef = useRef<SearchAddon | null>(null);

  const settings = useAppStore((s) => s.settings);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle:
        (settings.cursor_style as 'block' | 'underline' | 'bar') || 'block',
      fontFamily: settings.font_family || "'Cascadia Mono', 'Consolas', monospace",
      fontSize: settings.font_size || 14,
      scrollback: settings.scrollback || 5000,
      allowProposedApi: true,
      theme: settings.theme === 'light-blue' ? LIGHT_THEME : DARK_THEME,
    });

    const fit = new FitAddon();
    const webLinks = new WebLinksAddon();
    const search = new SearchAddon();
    term.loadAddon(fit);
    term.loadAddon(webLinks);
    term.loadAddon(search);
    term.open(el);
    fit.fit();

    termRef.current = term;
    fitRef.current = fit;
    searchAddonRef.current = search;

    const dispData = term.onData((data) => {
      api.writeTerminal(terminalId, encodeTextToBase64(data)).catch(() => {});
    });

    const dispResize = term.onResize(({ cols, rows }) => {
      api.resizeTerminal(terminalId, cols, rows).catch(() => {});
    });

    // Right-click copy or paste
    const handleContextMenu = async (e: MouseEvent) => {
      e.preventDefault();
      const sel = term.getSelection();
      if (sel) {
        await navigator.clipboard.writeText(sel);
        term.clearSelection();
      } else {
        const clip = await navigator.clipboard.readText().catch(() => '');
        if (clip) {
          api.writeTerminal(terminalId, encodeTextToBase64(clip)).catch(() => {});
        }
      }
    };
    el.addEventListener('contextmenu', handleContextMenu);

    // Ctrl+F inside terminal
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    el.addEventListener('keydown', handleKeyDown);

    let unlistenData: (() => void) | null = null;
    api
      .onTerminalData((ev) => {
        if (ev.terminal_id === terminalId) {
          term.write(decodeBase64ToBytes(ev.data_b64));
        }
      })
      .then((fn) => {
        unlistenData = fn;
      });

    const ro = new ResizeObserver(() => {
      if (el.offsetWidth > 0 && el.offsetHeight > 0) {
        fit.fit();
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      el.removeEventListener('contextmenu', handleContextMenu);
      el.removeEventListener('keydown', handleKeyDown);
      dispData.dispose();
      dispResize.dispose();
      if (unlistenData) unlistenData();
      term.dispose();
    };
  }, [terminalId]);

  // Sync settings dynamically
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.theme = settings.theme === 'light-blue' ? LIGHT_THEME : DARK_THEME;
    term.options.fontSize = settings.font_size || 14;
    term.options.fontFamily =
      settings.font_family || "'Cascadia Mono', 'Consolas', monospace";
    term.options.cursorStyle =
      (settings.cursor_style as 'block' | 'underline' | 'bar') || 'block';
    fitRef.current?.fit();
  }, [settings.font_size, settings.font_family, settings.cursor_style, settings.theme]);

  // Refit & focus when tab becomes visible
  useEffect(() => {
    if (active) {
      const timer = setTimeout(() => {
        fitRef.current?.fit();
        termRef.current?.focus();
      }, 30);
      return () => clearTimeout(timer);
    }
  }, [active]);

  return (
    <div
      style={{
        display: active ? 'flex' : 'none',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        position: 'relative',
      }}
    >
      {searchOpen && (
        <div className="term-search-bar">
          <Search size={13} color="var(--accent-cyan)" />
          <input
            className="input"
            style={{ height: 24, width: 220 }}
            autoFocus
            placeholder="在终端中搜索..."
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              if (e.target.value) searchAddonRef.current?.findNext(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                searchAddonRef.current?.findNext(searchText);
              } else if (e.key === 'Escape') {
                setSearchOpen(false);
              }
            }}
          />
          <button
            className="btn btn-sm"
            style={{ height: 24 }}
            onClick={() => searchAddonRef.current?.findPrevious(searchText)}
          >
            <ChevronUp size={13} />
          </button>
          <button
            className="btn btn-sm"
            style={{ height: 24 }}
            onClick={() => searchAddonRef.current?.findNext(searchText)}
          >
            <ChevronDown size={13} />
          </button>
          <button
            className="tab-close"
            onClick={() => setSearchOpen(false)}
          >
            <X size={13} />
          </button>
        </div>
      )}

      <div ref={containerRef} className="xterm-host" />

      {closed && (
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            right: 16,
            padding: '7px 12px',
            borderRadius: 6,
            background: 'rgba(15, 26, 51, 0.92)',
            border: '1px solid rgba(239, 68, 68, 0.5)',
            color: '#fca5a5',
            fontSize: 12,
          }}
        >
          会话已断开: {closeReason || '连接已关闭'}
        </div>
      )}
    </div>
  );
}
