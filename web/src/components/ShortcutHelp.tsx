import { Modal } from './Modal';

export const SHORTCUTS: [string, string][] = [
  ['c', 'Create issue'],
  ['/', 'Search'],
  ['g t', 'Go to Today'],
  ['g b', 'Go to current project board'],
  ['g s', 'Go to Backlog / sprint planning'],
  ['j / k', 'Move selection down / up'],
  ['Enter', 'Open selected issue'],
  ['e', 'Edit title'],
  ['.', 'Mark selected issue done'],
  ['Esc', 'Close panel or dialog'],
  ['?', 'Show this help'],
];

export function ShortcutHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts">
      <table className="w-full text-sm">
        <tbody>
          {SHORTCUTS.map(([k, d]) => (
            <tr key={k} className="border-b border-slate-100 dark:border-slate-800">
              <td className="py-1.5 pr-4">
                {k.split(' ').map((part, i) => (
                  <span key={i} className="kbd mr-1">
                    {part}
                  </span>
                ))}
              </td>
              <td className="py-1.5">{d}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
