// True while a newer offline map is on offer. Re-renders only when that flips, not on every download progress tick.
import { useSyncExternalStore } from "react";
import * as packs from "./offlinePacks";

export const useMapUpdate = () => useSyncExternalStore(packs.subscribe, () => packs.getState().map.status === "update");
