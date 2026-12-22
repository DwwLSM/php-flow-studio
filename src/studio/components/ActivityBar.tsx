import { useAppStore } from '../../state/store';
import { st } from '../studioI18n';
import { useStudioStore, type SidebarTab } from '../studioStore';
import { IconDatabase, IconDownload, IconFiles } from '../../components/Icons';

const ITEMS: { id: SidebarTab; icon: React.ReactNode; key: 'abExplorer' | 'abDatabase' | 'abTemplates' }[] = [
  { id: 'explorer', icon: <IconFiles size={19} />, key: 'abExplorer' },
  { id: 'database', icon: <IconDatabase size={19} />, key: 'abDatabase' },
  { id: 'templates', icon: <IconDownload size={19} />, key: 'abTemplates' },
];

export default function ActivityBar() {
  const language = useAppStore((s) => s.language);
  const tab = useStudioStore((s) => s.sidebarTab);
  const open = useStudioStore((s) => s.sidebarOpen);
  const setTab = useStudioStore((s) => s.setSidebarTab);
  return (
    <nav className="studio-rail" aria-label={st(language, 'studioTitle')}>
      {ITEMS.map((it) => {
        const label = st(language, it.key);
        const on = open && tab === it.id;
        return (
          <button
            key={it.id}
            type="button"
            data-rail={it.id}
            className={'studio-rail-btn' + (on ? ' is-on' : '')}
            title={label}
            aria-label={label}
            aria-pressed={on}
            onClick={() => setTab(it.id)}
          >
            {it.icon}
          </button>
        );
      })}
    </nav>
  );
}
