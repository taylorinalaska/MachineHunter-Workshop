#ifndef MH_EVENTS_H
#define MH_EVENTS_H

#include "mh_host.h"
#include "MHEffectEmitters.h"

/* A custom map's events (manifest "events"): what happens when. An event runs when any of
   its triggers happens and all of its conditions hold, then does its actions in order
   (waits included). Events refer to each other by their index in the list. */
#define MH_MAX_EVENTS 64u
#define MH_MAX_EVENT_WHENS 256u
#define MH_MAX_EVENT_CONDITIONS 128u
#define MH_MAX_EVENT_ACTIONS 512u
#define MH_MAX_EVENT_CELLS 1024u
#define MH_MAX_EVENT_TARGETS 256u
#define MH_MAX_EVENT_RUNS 32u
#define MH_EVENT_COUNTERS 8u
#define MH_EVENT_TEXT 64u
#define MH_EVENT_NAME 40u

enum {
    MH_WHEN_START=1, MH_WHEN_TIME, MH_WHEN_ENTER, MH_WHEN_DESTROYED, MH_WHEN_KILLED, MH_WHEN_COLLECTED, MH_WHEN_EVENT
};
enum { MH_IF_KEY=1, MH_IF_RAN, MH_IF_COUNTER };
enum { MH_OP_AT_LEAST=1, MH_OP_AT_MOST, MH_OP_EXACTLY };
enum {
    MH_DO_DOORS=1, MH_DO_BREAK, MH_DO_CELLS, MH_DO_EFFECT, MH_DO_REVEAL, MH_DO_SOUND, MH_DO_MESSAGE, MH_DO_KEY,
    MH_DO_COUNTER, MH_DO_WAIT, MH_DO_EVENT, MH_DO_COUNTDOWN, MH_DO_STOP_COUNTDOWN, MH_DO_EXIT, MH_DO_WIN, MH_DO_LOSE
};
enum { MH_EVENT_RUN=1, MH_EVENT_ENABLE, MH_EVENT_DISABLE };

/* A cell of a layer, with a value: a door's channel, a cell's new definition, or (for watched
   cells) the definition it started with. */
typedef struct MHEventCell {
    mh_u32 x, y, value;
} MHEventCell;

/* An entity, found by where it was placed and what it is; its state is followed from the map object. */
typedef struct MHEventTarget {
    mh_u32 group, layer, x, y, type;
    mh_u32 object;      /* map object handle, 0 until found */
    mh_i32 health;      /* last seen while it had an actor */
    mh_i32 near;        /* last seen within reach of the player */
    mh_u8 seen, done;   /* it had an actor; it was killed or collected */
} MHEventTarget;

typedef struct MHEventWhen {
    mh_u32 kind, group, layer;
    mh_u32 first, count;    /* cells or targets */
    mh_u32 value;           /* TIME: ms; EVENT: event index; KILLED/COLLECTED: 1 = all */
    mh_u8 armed;            /* ENTER: the player was outside, so stepping in counts */
} MHEventWhen;

typedef struct MHEventCondition {
    mh_u32 kind, a, b;
    mh_i32 c;
} MHEventCondition;

typedef struct MHEventAction {
    mh_u32 kind, group, layer;
    mh_u32 first, count;    /* cells or targets */
    mh_u32 value;           /* ms, key, counter, event, retail sound */
    mh_u32 op;              /* EVENT: run/enable/disable; KEY: 1 give */
    mh_i32 number;          /* COUNTER: amount */
    char text[MH_EVENT_TEXT];
    MHEffectEmitter effect;
    const void *sound_entry;    /* SOUND: a WAV of the package */
    mh_u32 sound;               /* its loaded handle */
} MHEventAction;

typedef struct MHEventDef {
    char name[MH_EVENT_NAME];
    mh_u32 enabled, repeat, runs;
    mh_u32 when_first, when_count, if_first, if_count, do_first, do_count;
    mh_u8 pending;          /* another event ran it, or an EVENT trigger fired */
} MHEventDef;

typedef struct MHEventSet {
    MHEventDef events[MH_MAX_EVENTS];
    mh_u32 event_count;
    MHEventWhen whens[MH_MAX_EVENT_WHENS];
    mh_u32 when_count;
    MHEventCondition conditions[MH_MAX_EVENT_CONDITIONS];
    mh_u32 condition_count;
    MHEventAction actions[MH_MAX_EVENT_ACTIONS];
    mh_u32 action_count;
    MHEventCell cells[MH_MAX_EVENT_CELLS];
    mh_u32 cell_count;
    MHEventTarget targets[MH_MAX_EVENT_TARGETS];
    mh_u32 target_count;
} MHEventSet;

/* Start running a map's events (the set stays owned by the caller), or stop with null. */
void MHEventsArm(const MHHostAPI *api, MHEventSet *set);
void MHEventsFrame(const MHHostAPI *api);
/* Whether an event has opened the level exit since the events were armed. */
int MHEventsExitOpened(void);

#endif
