#include "MHEvents.h"
#include "MHSwitches.h"
#include "mh.h"
#include "MHAPI.h"
#include "MHSoundSystem.h"
#include "MHGameSystems.h"

/* Main game flow: 10 while a level is played, -1 once it is won (the game then shows its statistics). */
#define MH_GAME_FLOW_STATE  0x004AF8CCu
#define MH_FLOW_PLAYING     10u
#define MH_FLOW_WON         0xFFFFFFFFu
#define MH_MISSION_LATCH    0x004B01E8u
#define MH_LEVEL_END_HANDLE 0x004A0C94u
#define MH_VA_RELEASE_HANDLE 0x00401429u
#define MH_VA_LEVEL_END     0x004012C6u
typedef void (__cdecl *PFN_ReleaseHandle)(mh_u32 handle);
typedef void (__cdecl *PFN_LevelEnd)(void);
/* A target that vanishes this close to the player (1/256 cell) was picked up. */
#define MH_PICKUP_REACH     (384L*65536L)

typedef struct MHEventRun {
    mh_u32 event, pc, resume;
    mh_u8 active;
} MHEventRun;

static MHEventSet *g_set;
static MHEventRun g_runs[MH_MAX_EVENT_RUNS];
static mh_i32 g_counters[MH_EVENT_COUNTERS];
static mh_u32 g_clock, g_last, g_started;
static int g_exit_open;
static char g_message[MH_EVENT_TEXT];
static mh_u32 g_message_until;
static char g_countdown_label[MH_EVENT_TEXT];
static mh_u32 g_countdown_end, g_countdown_event;
static mh_u8 g_countdown_on;
static MHSubscription g_draw;

static void copy_text(char *dst, const char *src, mh_u32 cap)
{
    mh_u32 i=0;
    while (src && src[i] && i+1u<cap) { dst[i]=src[i]; ++i; }
    dst[i]=0;
}

static void log_event(const MHHostAPI *api, const char *what, const MHEventDef *e)
{
    char line[96];
    copy_text(line,what,sizeof(line));
    {
        mh_u32 n=0; while (line[n]) ++n;
        copy_text(line+n,e->name,sizeof(line)-n);
    }
    api->log(line);
}

static void MH_STDCALL draw(const MHAPI *mh, const MHEvent *event, void *context)
{
    mh_i32 w=320,h=240;
    char text[MH_EVENT_TEXT+16];
    (void)event;(void)context;
    if (!g_set || !mh->map.loaded()) return;
    MHDrawSize(&w,&h);
    if (g_message[0] && g_clock<g_message_until) {
        mh_i32 tw=MHDrawTextWidth(g_message,1u);
        MHDrawText((w-tw)/2,h/4,g_message,MHDrawColor(0xFFFFFFu),1u);
    }
    if (g_countdown_on) {
        mh_u32 left=g_countdown_end>g_clock ? (g_countdown_end-g_clock+999u)/1000u : 0u;
        mh_u32 n=0,m=left/60u,s=left%60u;
        copy_text(text,g_countdown_label,MH_EVENT_TEXT);
        while (text[n]) ++n;
        if (n) text[n++]=' ';
        if (m>=10u) text[n++]=(char)('0'+m/10u%10u);
        text[n++]=(char)('0'+m%10u);
        text[n++]=':';
        text[n++]=(char)('0'+s/10u);
        text[n++]=(char)('0'+s%10u);
        text[n]=0;
        MHDrawText(w-MHDrawTextWidth(text,1u)-8,8,text,MHDrawColor(left<=10u ? 0xFF6060u : 0xFFFFFFu),1u);
    }
}

void MHEventsArm(const MHHostAPI *api, MHEventSet *set)
{
    const MHAPI *mh=MHAPIGet();
    mh_u32 i;
    g_set=set;
    for (i=0;i<MH_MAX_EVENT_RUNS;++i) g_runs[i].active=0;
    for (i=0;i<MH_EVENT_COUNTERS;++i) g_counters[i]=0;
    g_clock=0; g_last=0; g_started=0;
    g_message[0]=0; g_message_until=0;
    g_countdown_on=0;
    g_exit_open=0;
    if (set && mh && !g_draw) g_draw=mh->runtime.subscribe(MH_EVENT_MASK_DRAW,draw,(void *)0);
    if (set) {
        for (i=0;i<set->event_count;++i) { set->events[i].runs=0; set->events[i].pending=0; }
        for (i=0;i<set->when_count;++i) set->whens[i].armed=0;
        for (i=0;i<set->target_count;++i) { MHEventTarget *t=&set->targets[i]; t->object=0; t->seen=0; t->done=0; t->health=0; t->near=0; }
        if (api && set->event_count) api->log("MH Maps: events armed");
    }
}

/* -------------------------------------------------------------- targets */

static void update_target(const MHAPI *mh, MHEventTarget *t, const MHEntityState *player)
{
    MHMapObjectState o;
    mh_u32 j,n;
    if (t->done) return;
    if (!t->object) {
        n=mh->map.object_count(t->group,t->layer);
        for (j=0;j<n;++j) {
            MHMapObject handle=mh->map.object_at(t->group,t->layer,j);
            if (!handle || !mh->map.object_get(handle,&o)) continue;
            if (o.map_type==t->type && o.position.x/65536L==(mh_i32)t->x && o.position.y/65536L==(mh_i32)t->y) { t->object=handle; break; }
        }
        if (!t->object) return;
    }
    if (!mh->map.object_get(t->object,&o)) o.entity=0; /* the object itself is gone */
    if (o.entity) {
        MHEntityState s;
        if (mh->entities.get(o.entity,&s)) {
            mh_i32 dx=s.position.x-player->position.x, dy=s.position.y-player->position.y;
            if (dx<0) dx=-dx;
            if (dy<0) dy=-dy;
            /* Seen alive, now out of health: killed, even while its actor lingers. */
            if (t->seen && t->health>0 && s.health<=0) { t->done=1; return; }
            t->health=s.health;
            t->near=dx<MH_PICKUP_REACH && dy<MH_PICKUP_REACH;
            t->seen=1;
        }
    } else if (t->seen) {
        /* Its actor is gone: killed at no health, picked up next to the player, else only put away for distance. */
        t->seen=0;
        if (t->health<=0 || t->near) t->done=1;
    }
}

/* ------------------------------------------------------------- triggers */

static int when_happened(const MHHostAPI *api, MHEventWhen *w, const MHCellState *here)
{
    mh_u32 i,done=0;
    switch (w->kind) {
    case MH_WHEN_START:
        return !g_started;
    case MH_WHEN_TIME:
        if (w->armed || g_clock<w->value) return 0;
        w->armed=1;
        return 1;
    case MH_WHEN_ENTER: {
        int inside=0;
        if (here && here->group==w->group && here->layer==w->layer)
            for (i=0;i<w->count;++i) {
                const MHEventCell *c=&g_set->cells[w->first+i];
                if (c->x==here->x && c->y==here->y) { inside=1; break; }
            }
        /* Stepping in counts, not standing there. */
        if (!inside) { w->armed=1; return 0; }
        if (!w->armed) return 0;
        w->armed=0;
        return 1;
    }
    case MH_WHEN_DESTROYED:
        for (i=0;i<w->count;++i) {
            MHEventCell *c=&g_set->cells[w->first+i];
            mh_u32 now=MHMapCellDefinition(api,w->group,w->layer,c->x,c->y);
            if (c->value==0xFFFFFFFFu) { c->value=now; continue; }
            if (now!=c->value && now!=0xFFFFFFFFu) { c->value=now; return 1; }
        }
        return 0;
    case MH_WHEN_KILLED:
    case MH_WHEN_COLLECTED:
        for (i=0;i<w->count;++i) if (g_set->targets[w->first+i].done) ++done;
        if (w->armed) return 0;
        if (w->value ? done==w->count && w->count : done>0u) { w->armed=1; return 1; }
        return 0;
    default:
        return 0;
    }
}

static int conditions_hold(const MHHostAPI *api, const MHEventDef *e)
{
    mh_u32 i;
    for (i=0;i<e->if_count;++i) {
        const MHEventCondition *c=&g_set->conditions[e->if_first+i];
        if (c->kind==MH_IF_KEY && MHMapHasChannel(api,c->a)!=(int)c->b) return 0;
        if (c->kind==MH_IF_RAN && c->a<g_set->event_count && (g_set->events[c->a].runs>0u)!=(c->b!=0u)) return 0;
        if (c->kind==MH_IF_COUNTER && c->a<MH_EVENT_COUNTERS) {
            mh_i32 v=g_counters[c->a];
            if (c->b==MH_OP_AT_LEAST ? v<c->c : c->b==MH_OP_AT_MOST ? v>c->c : v!=c->c) return 0;
        }
    }
    return 1;
}

static void start_run(const MHHostAPI *api, mh_u32 index)
{
    mh_u32 i;
    MHEventDef *e=&g_set->events[index];
    e->runs++;
    log_event(api,"MH Maps: event ran: ",e);
    for (i=0;i<MH_MAX_EVENT_RUNS;++i)
        if (!g_runs[i].active) { g_runs[i].active=1; g_runs[i].event=index; g_runs[i].pc=0; g_runs[i].resume=0; break; }
    if (i==MH_MAX_EVENT_RUNS) api->log("MH Maps: too many events running at once; one was skipped");
    /* Events that wait for this one. */
    for (i=0;i<g_set->event_count;++i) {
        MHEventDef *other=&g_set->events[i];
        mh_u32 k;
        for (k=0;k<other->when_count;++k) {
            const MHEventWhen *w=&g_set->whens[other->when_first+k];
            if (w->kind==MH_WHEN_EVENT && w->value==index) other->pending=1;
        }
    }
}

/* -------------------------------------------------------------- actions */

static void reveal_target(const MHAPI *mh, MHEventTarget *t)
{
    MHMapObjectState o;
    mh_u32 j,n=mh->map.object_count(t->group,t->layer);
    for (j=0;j<n;++j) {
        MHMapObject handle=mh->map.object_at(t->group,t->layer,j);
        if (!handle || !mh->map.object_get(handle,&o)) continue;
        if (o.map_type!=t->type || o.position.x/65536L!=(mh_i32)t->x || o.position.y/65536L!=(mh_i32)t->y) continue;
        mh->map.object_set_enabled(handle,1);
        /* Far from the player the game puts it away again; it appears when the player comes near. */
        mh->map.object_spawn(handle);
        return;
    }
}

/* Do one action. Returns 0 when the run must wait. */
static int act(const MHHostAPI *api, const MHAPI *mh, MHEventRun *run, const MHEventAction *a)
{
    mh_u32 i;
    switch (a->kind) {
    case MH_DO_DOORS:
        for (i=0;i<a->count;++i) {
            const MHEventCell *c=&g_set->cells[a->first+i];
            if (c->value>=6u) MHMapGrantChannel(api,c->value);
            MHMapOpenDoor(api,a->group,a->layer,c->x,c->y);
        }
        break;
    case MH_DO_BREAK:
        for (i=0;i<a->count;++i) MHMapBreakCell(api,a->group,a->layer,g_set->cells[a->first+i].x,g_set->cells[a->first+i].y);
        break;
    case MH_DO_CELLS:
        for (i=0;i<a->count;++i) {
            const MHEventCell *c=&g_set->cells[a->first+i];
            mh->map.cell_set_definition(a->group,a->layer,c->x,c->y,(mh_u16)c->value);
        }
        break;
    case MH_DO_EFFECT:
        MHEffectBurst(&a->effect);
        break;
    case MH_DO_REVEAL:
        for (i=0;i<a->count;++i) reveal_target(mh,&g_set->targets[a->first+i]);
        break;
    case MH_DO_SOUND:
        if (a->sound) MHSoundPlayWav(a->sound);
        else if (a->value) mh->sound.play_retail(a->value);
        break;
    case MH_DO_MESSAGE:
        copy_text(g_message,a->text,sizeof(g_message));
        g_message_until=g_clock+a->value;
        break;
    case MH_DO_KEY:
        if (a->op) MHMapGrantChannel(api,a->value); else MHMapTakeKey(api,a->value);
        break;
    case MH_DO_COUNTER:
        if (a->value<MH_EVENT_COUNTERS) g_counters[a->value]+=a->number;
        break;
    case MH_DO_WAIT:
        if (!run->resume) { run->resume=g_clock+a->value; return 0; }
        if (g_clock<run->resume) return 0;
        run->resume=0;
        break;
    case MH_DO_EVENT:
        if (a->value>=g_set->event_count) break;
        if (a->op==MH_EVENT_RUN) g_set->events[a->value].pending=2;
        else g_set->events[a->value].enabled=a->op==MH_EVENT_ENABLE;
        break;
    case MH_DO_COUNTDOWN:
        copy_text(g_countdown_label,a->text,sizeof(g_countdown_label));
        g_countdown_end=g_clock+a->value;
        g_countdown_event=a->number<0 ? 0xFFFFFFFFu : (mh_u32)a->number;
        g_countdown_on=1;
        break;
    case MH_DO_STOP_COUNTDOWN:
        g_countdown_on=0;
        break;
    case MH_DO_EXIT:
        g_exit_open=1;
        mh->game.set_exit_ready(1);
        mh->game.set_mission_complete(1);
        break;
    case MH_DO_WIN: {
        /* Mission latch 2: complete and already announced. At 1 the game would
           announce it during the level's teardown, which crashes. */
        mh_u32 won=MH_FLOW_WON, announced=2u;
        g_exit_open=1;
        mh->game.set_exit_ready(1);
        api->write_memory(MH_MISSION_LATCH,&announced,4);
        api->write_memory(MH_GAME_FLOW_STATE,&won,4);
        /* The game handles flow -1 at the end of its play update (0x004276F0),
           in the frame the exit sets it; here it is past that point, so do
           the same now: release 0x004A0C94, then the single-player level end
           (statistics, flow 11). Left at -1, the next frame has no handler. */
        {
            mh_u32 handle=0;
            api->read_memory(MH_LEVEL_END_HANDLE,&handle,4);
            if (handle) ((PFN_ReleaseHandle)MH_VA_RELEASE_HANDLE)(handle);
            ((PFN_LevelEnd)MH_VA_LEVEL_END)();
        }
        api->log("MH Maps: an event won the level");
        break;
    }
    case MH_DO_LOSE:
        mh->entities.set_health(mh->entities.player(),0);
        break;
    default:
        break;
    }
    return 1;
}

static void step_runs(const MHHostAPI *api, const MHAPI *mh)
{
    mh_u32 i;
    for (i=0;i<MH_MAX_EVENT_RUNS;++i) {
        MHEventRun *run=&g_runs[i];
        const MHEventDef *e;
        if (!run->active) continue;
        e=&g_set->events[run->event];
        while (run->pc<e->do_count) {
            if (!act(api,mh,run,&g_set->actions[e->do_first+run->pc])) break;
            ++run->pc;
        }
        if (run->pc>=e->do_count) run->active=0;
    }
}

/* ---------------------------------------------------------------- frame */

void MHEventsFrame(const MHHostAPI *api)
{
    const MHAPI *mh=MHAPIGet();
    MHCellState here;
    MHEntityState player;
    mh_u32 i,k,now,flow=0;
    int located;
    if (!g_set || !g_set->event_count || !mh || !mh->map.loaded()) return;
    /* Event time runs only while the level is played: not paused, not in menus. */
    now=api->time ? api->time() : 0u;
    api->read_memory(MH_GAME_FLOW_STATE,&flow,4);
    if (g_last && flow==MH_FLOW_PLAYING && now>g_last && now-g_last<1000u) g_clock+=now-g_last;
    g_last=now;
    if (flow!=MH_FLOW_PLAYING) return;
    if (!mh->entities.get(mh->entities.player(),&player)) return;
    located=mh->map.entity_cell(mh->entities.player(),&here);

    for (i=0;i<g_set->target_count;++i) update_target(mh,&g_set->targets[i],&player);

    if (g_countdown_on && g_clock>=g_countdown_end) {
        g_countdown_on=0;
        if (g_countdown_event<g_set->event_count) g_set->events[g_countdown_event].pending=2;
        else mh->entities.set_health(mh->entities.player(),0);
    }

    for (i=0;i<g_set->event_count;++i) {
        MHEventDef *e=&g_set->events[i];
        int forced=e->pending==2, fire=forced;
        /* Every trigger is checked each frame so edge states (stepping in, a cell changing) stay current. */
        for (k=0;k<e->when_count;++k) {
            MHEventWhen *w=&g_set->whens[e->when_first+k];
            if (w->kind==MH_WHEN_EVENT) { if (e->pending==1) fire=1; continue; }
            if (when_happened(api,w,located ? &here : 0)) fire=1;
        }
        e->pending=0;
        if (!fire) continue;
        /* "Run event" runs it whatever its own switches; its own triggers respect them. */
        if (!e->enabled && !forced) { log_event(api,"MH Maps: event is disabled: ",e); continue; }
        if (!e->repeat && e->runs) continue;
        if (!conditions_hold(api,e)) { log_event(api,"MH Maps: event's conditions not met: ",e); continue; }
        start_run(api,i);
    }
    g_started=1;
    step_runs(api,mh);
}

int MHEventsExitOpened(void)
{
    return g_exit_open;
}
