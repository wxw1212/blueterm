import { useEffect } from 'react';
import { api } from './api/tauri';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { GroupModal } from './components/GroupModal';
import { HostModal } from './components/HostModal';
import { HostsView } from './components/HostsView';
import { KeysView } from './components/KeysView';
import { MonitorView } from './components/MonitorView';
import { SessionWorkspace } from './components/SessionWorkspace';
import { SettingsModal } from './components/SettingsModal';
import { SnippetsView } from './components/SnippetsView';
import { TitleBar } from './components/TitleBar';
import { ToastContainer } from './components/ToastContainer';
import { useAppStore } from './store/useAppStore';

export function App() {
  const {
    initStore,
    activeMainView,
    tabs,
    activeTabId,
    markTerminalClosed,
    updateTransfer,
    setPaletteOpen,
  } = useAppStore();

  useEffect(() => {
    initStore();

    let unlistenClosed: (() => void) | null = null;
    let unlistenProgress: (() => void) | null = null;

    api
      .onTerminalClosed((ev) => {
        markTerminalClosed(ev.terminal_id, ev.reason);
      })
      .then((fn) => {
        unlistenClosed = fn;
      });

    api
      .onSftpProgress((ev) => {
        updateTransfer(ev);
      })
      .then((fn) => {
        unlistenProgress = fn;
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (unlistenClosed) unlistenClosed();
      if (unlistenProgress) unlistenProgress();
    };
  }, []);

  return (
    <div className="app-shell">
      <TitleBar />

      <main className="main-body">
        {activeMainView === 'hosts' && <HostsView />}
        {activeMainView === 'monitor' && <MonitorView />}
        {activeMainView === 'snippets' && <SnippetsView />}
        {activeMainView === 'keys' && <KeysView />}

        {tabs.map((tab) => (
          <SessionWorkspace
            key={tab.id}
            tab={tab}
            visible={activeMainView === 'session' && activeTabId === tab.id}
          />
        ))}
      </main>

      <HostModal />
      <GroupModal />
      <SettingsModal />
      <CommandPaletteModal />
      <ToastContainer />
    </div>
  );
}

export default App;
