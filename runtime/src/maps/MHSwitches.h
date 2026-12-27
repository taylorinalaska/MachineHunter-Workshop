#ifndef MH_SWITCHES_H
#define MH_SWITCHES_H

#include "mh_host.h"

/* A custom map's doors (manifest "doors") and the cell operations events use.
   A door is a native reversible cell sequence (class 0x1000) whose gate is touch (0), a key
   (1..5) or an access channel no pickup grants (6..31), which an event grants when it opens
   the door. Doors open as the player approaches them; key doors also give the game's
   "key needed" voice. Collected keys last until the map ends or something takes them. */
#define MH_MAX_SWITCH_DOORS 64u

typedef struct MHSwitchDoor {
    mh_u32 group, layer, x, y, lock, axis; /* axis 1 north-south passage, 2 east-west; 0 read it from the cell */
} MHSwitchDoor;

void MHSwitchesArm(const MHSwitchDoor *doors, mh_u32 door_count);
void MHSwitchesFrame(const MHHostAPI *api);
/* Keys last for a custom-map session; explicit mod revocation remains supported. */
void MHSwitchesResetKeys(void);
void MHSwitchesRevokeKeys(mh_u32 mask);

/* Grant an access channel (1..31): keys 1..5 count as collected, channels 6..31 unlock their doors. */
void MHMapGrantChannel(const MHHostAPI *api, mh_u32 channel);
/* Take a key (1..5) away. */
void MHMapTakeKey(const MHHostAPI *api, mh_u32 key);
/* Whether the player holds a key (1..5) or a channel has been granted. */
int MHMapHasChannel(const MHHostAPI *api, mh_u32 channel);
/* Open the door sequence in a cell (and its partner), as the game's adjacent-door action does. */
int MHMapOpenDoor(const MHHostAPI *api, mh_u32 group, mh_u32 layer, mh_u32 x, mh_u32 y);
/* Break a destructible cell as a shot would: its effect, its sound, its replacement. */
int MHMapBreakCell(const MHHostAPI *api, mh_u32 group, mh_u32 layer, mh_u32 x, mh_u32 y);
/* The definition a cell shows now, or 0xFFFFFFFF. */
mh_u32 MHMapCellDefinition(const MHHostAPI *api, mh_u32 group, mh_u32 layer, mh_u32 x, mh_u32 y);

#endif
