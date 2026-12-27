/** The one place app-level dialogs are opened from. The shell renders whichever is open. */
import { create } from 'zustand';

export type DialogId = 'newMap' | 'openLevel' | 'help' | 'palette' | 'shortcuts' | 'about';

export const useDialogs = create<{ open: DialogId | null; arg?: string }>(() => ({ open: null }));

export const openDialog = (open: DialogId, arg?: string): void => useDialogs.setState({ open, arg });
export const closeDialog = (): void => useDialogs.setState({ open: null, arg: undefined });
