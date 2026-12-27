import { useEffect } from 'react';
import { Shell } from './shell/Shell.tsx';
import { useApp } from './state/app.ts';

function Setup() {
  const status = useApp((s) => s.status);
  const error = useApp((s) => s.loadError);
  const boot = useApp((s) => s.boot);
  const have = (ok: boolean | undefined) => <span className={ok ? 'pill ok' : 'pill bad'}>{ok ? 'found' : 'missing'}</span>;
  return (
    <div className="splash">
      <div className="box">
        <h1>Machine Hunter Studio</h1>
        <p className="dim">The Studio reads the game straight from your own copy of Machine Hunter. Run <b>Setup.bat</b> and pick your game folder; it copies in the files below.</p>
        {error && (
          <p className="card" style={{ marginTop: 14, borderColor: 'var(--red)', textAlign: 'left' }}>
            {error}
          </p>
        )}
        <div className="steps">
          <div className="card row">
            <div className="grow">
              <b>game/DATA/DATA.ARC</b>
              <div className="dim">The game's data archive, from the DATA folder of your disc or install.</div>
            </div>
            {have(status?.game.archive)}
          </div>
          <div className="card row">
            <div className="grow">
              <b>retail/MACHHUNT_ORIGINAL.EXE</b>
              <div className="dim">The untouched retail executable (699,904 bytes). Tables such as levels and briefings are read from it.</div>
            </div>
            {have(status?.retailExecutable)}
          </div>
        </div>
        <p className="dim" style={{ marginTop: 14 }}>
          Folder: <code>{status?.root ?? '…'}</code>
        </p>
        <button className="primary" style={{ marginTop: 16 }} onClick={() => void boot()}>
          Check again
        </button>
      </div>
    </div>
  );
}

export function App() {
  const { game, loading, boot } = useApp();

  useEffect(() => {
    void boot();
  }, [boot]);

  if (loading) {
    return (
      <div className="splash">
        <div className="box">
          <div className="spinner" />
          <h2>Machine Hunter Studio</h2>
          <p className="dim" style={{ marginTop: 6 }}>
            {loading}
          </p>
        </div>
      </div>
    );
  }
  if (!game) return <Setup />;
  return <Shell />;
}
