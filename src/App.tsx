import { useCallback, useEffect, useState } from 'react';
import { CURATED_MOVIES } from './data/catalog';
import { LandingLobby } from './components/LandingLobby';
import { RoomEntryModal } from './components/RoomEntryModal';
import { ScreeningRoom } from './components/ScreeningRoom';
import type { MovieItem } from './types/theater';
import { generateRoomCode, parseHashRoute, sanitizeDisplayName } from './utils/sync';

const NAME_STORAGE_KEY = 'movieparty_display_name';
const CLIENT_ID_STORAGE_KEY = 'movieparty_client_id';

function getOrCreateClientId(): string {
  try {
    const existing = sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing) return existing;
    const generated = `mp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `mp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }
}

function getSavedName(): string {
  try {
    return sanitizeDisplayName(localStorage.getItem(NAME_STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}

interface ActiveSession {
  roomCode: string;
  role: 'host' | 'guest';
  displayName: string;
  initialMovieId?: string;
}

interface PendingEntry {
  mode: 'create' | 'join';
  roomCode?: string;
  movie?: MovieItem;
}

export default function App() {
  const [clientId] = useState(getOrCreateClientId);
  const [savedName, setSavedName] = useState(getSavedName);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [pendingEntry, setPendingEntry] = useState<PendingEntry | null>(null);

  const syncFromHash = useCallback(() => {
    const route = parseHashRoute(window.location.hash);
    if (route.view === 'room' && route.roomCode) {
      const remembered = getSavedName();
      if (route.autostart) {
        setSession({
          roomCode: route.roomCode,
          role: 'host',
          displayName: remembered || 'Maya',
          initialMovieId: CURATED_MOVIES[0].id,
        });
        setPendingEntry(null);
      } else {
        setPendingEntry({ mode: 'join', roomCode: route.roomCode });
      }
      return;
    }

    // Support top-level ?autostart=1 convenience check as well
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get('autostart') === '1') {
      const code = generateRoomCode();
      window.location.hash = `/room/${code}`;
      setSession({
        roomCode: code,
        role: 'host',
        displayName: getSavedName() || 'Maya',
        initialMovieId: CURATED_MOVIES[0].id,
      });
    }
  }, []);

  useEffect(() => {
    syncFromHash();
    const onHashChange = () => {
      const route = parseHashRoute(window.location.hash);
      if (route.view === 'lobby') {
        setSession(null);
        setPendingEntry(null);
      } else if (route.roomCode) {
        setSession((current) => (current?.roomCode === route.roomCode ? current : null));
        syncFromHash();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [syncFromHash]);

  const persistName = (name: string) => {
    setSavedName(name);
    try {
      localStorage.setItem(NAME_STORAGE_KEY, name);
    } catch {
      // Ignore storage error
    }
  };

  const handleRequestCreate = useCallback((movie: MovieItem) => {
    setPendingEntry({ mode: 'create', movie });
  }, []);

  const handleRequestJoin = useCallback((code: string) => {
    setPendingEntry({ mode: 'join', roomCode: code });
  }, []);

  const handleConfirmEntry = useCallback(
    (name: string) => {
      if (!pendingEntry) return;
      persistName(name);

      if (pendingEntry.mode === 'join' && pendingEntry.roomCode) {
        const code = pendingEntry.roomCode;
        window.location.hash = `/room/${code}`;
        setPendingEntry(null);
        setSession({ roomCode: code, role: 'guest', displayName: name });
        return;
      }

      const code = generateRoomCode();
      window.location.hash = `/room/${code}`;
      setPendingEntry(null);
      setSession({
        roomCode: code,
        role: 'host',
        displayName: name,
        initialMovieId: pendingEntry.movie?.id ?? CURATED_MOVIES[0].id,
      });
    },
    [pendingEntry]
  );

  const handleExitRoom = useCallback(() => {
    setSession(null);
    window.location.hash = '/';
  }, []);

  if (session) {
    return (
      <ScreeningRoom
        roomCode={session.roomCode}
        role={session.role}
        displayName={session.displayName}
        clientId={clientId}
        initialMovieId={session.initialMovieId}
        onExit={handleExitRoom}
      />
    );
  }

  return (
    <>
      <LandingLobby
        onCreateRoom={handleRequestCreate}
        onJoinRoomCode={handleRequestJoin}
      />
      {pendingEntry && (
        <RoomEntryModal
          mode={pendingEntry.mode}
          roomCode={pendingEntry.roomCode}
          selectedMovie={pendingEntry.movie}
          defaultName={savedName}
          onClose={() => setPendingEntry(null)}
          onConfirm={handleConfirmEntry}
        />
      )}
    </>
  );
}
