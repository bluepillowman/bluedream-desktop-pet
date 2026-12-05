type SpriteLayout = "humanoid" | "hover" | "dual";

interface PetRosterItem {
  id: string;
  name: string;
  layout: SpriteLayout;
  enabled: boolean;
  sprite: string;
}

interface CatalogPet {
  id: string;
  name: string;
  layout: SpriteLayout;
  version: number;
  preview: string;
  downloaded: boolean;
  available: boolean;
}

interface CatalogState {
  channelState: "bundled" | "live" | "cached";
  pets: CatalogPet[];
}

type ClipboardEntry =
  | { id: string; time: number; kind: "text"; text: string }
  | { id: string; time: number; kind: "files"; files: string[]; cut: boolean };

interface NetEaseSnapshot {
  running: boolean;
  hidden: boolean;
  connected: boolean;
  playing: boolean;
  canToggle: boolean;
  title: string;
  lyricsReady: boolean;
  lyricLine: string;
  translation: string;
}

interface Window {
  petDesktop: {
    updateRegions(regions: number[][]): void;
    setPointerCaptured(active: boolean): void;
    setMode(mode: string): void;
    setLyricsEnabled(enabled: boolean): void;
    togglePlayback(): Promise<boolean>;
    getRoster(): Promise<PetRosterItem[]>;
    onRoster(callback: (items: PetRosterItem[]) => void): void;
    openPanel(view: "settings" | "clipboard"): void;
    openMenu(): void;
    onCommand(callback: (action: string, value?: string) => void): void;
    onMedia(callback: (snapshot: NetEaseSnapshot) => void): void;
  };
  petSettings: {
    get(): Promise<{ roster: PetRosterItem[]; autostart: boolean; catalog: CatalogState }>;
    autostart(enabled: boolean): Promise<boolean>;
    setEnabled(id: string, enabled: boolean): Promise<PetRosterItem[]>;
    remove(id: string): Promise<{ roster: PetRosterItem[]; catalog: CatalogState } | null>;
    openAbout(destination: "github" | "project"): Promise<void>;
    refresh(): Promise<CatalogState>;
    download(id: string): Promise<CatalogState>;
    onRoster(callback: (items: PetRosterItem[]) => void): void;
  };
  petClipboard: {
    get(): Promise<ClipboardEntry[]>;
    restore(id: string): Promise<void>;
    dragFiles(id: string): void;
    onChange(callback: (history: ClipboardEntry[]) => void): void;
    onError(callback: (message: string) => void): void;
  };
}
