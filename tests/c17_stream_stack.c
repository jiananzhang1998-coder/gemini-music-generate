/* Host-only high-water estimate for downward-growing Linux/macOS pthread
 * stacks. Run an optimized, unsanitized build with -pthread [seedCount].
 * Thread setup, synchronization and libc are included in the raw peak.
 * Each pass uses a fresh stack. The empty pass is a control and the L1
 * pass runs only the planner. Neither is part of the L2/L3 stream peak. */
#include <limits.h>
#include <pthread.h>
#include <sys/mman.h>
#include <unistd.h>
#include "harmony_engine.h"

enum { STACK_BYTES = 512u * 1024u, SENTINEL = 0xa5, PLAN_SLOTS = 320 };
enum { PLAN_ONLY = -1, EMPTY_PASS = 0 };

typedef struct {
    ChordSpec slots[PLAN_SLOTS];
    ArrangementStream stream;
} HostStorage;

typedef struct {
    size_t peak, peak_slots, blocks, events, pad_events, velocity_sum;
} Measurement;

typedef struct {
    pthread_mutex_t mutex;
    pthread_cond_t changed;
    bool pending, stop;
    int width;
    const volatile unsigned char *stack;
    const GeneratorOptions *options;
    const MasterClockBus *clock;
    ChordArray *score;
    HostStorage *work;
    ArrangementStatus status;
    Measurement *result;
} Runner;

/* Separate frames keep the planner and stream out of each other's peaks. */
static __attribute__((noinline)) ArrangementStatus plan(Runner *r) {
    if (!build_and_mutate_progression(r->options, r->score)) return ARR_INVALID;
    return ARR_DONE;
}

static __attribute__((noinline)) ArrangementStatus consume(Runner *r) {
    ArrangementStream *stream = &r->work->stream;
    if (!arrangement_stream_begin(stream, r->score, r->options, r->clock, r->width))
        return ARR_INVALID;
    ArrangementBlock block;
    ArrangementStatus status;
    while ((status = arrangement_stream_next(stream, &block)) == ARR_BLOCK) {
        ++r->result->blocks;
        r->result->events += block.drum_count + block.bass_count + block.comp_count + block.pad_count;
        r->result->pad_events += block.pad_count;
        for (size_t i = 0; i < block.drum_count; ++i) r->result->velocity_sum += block.drums[i].velocity;
        for (size_t i = 0; i < block.bass_count; ++i) r->result->velocity_sum += block.bass[i].velocity;
        for (size_t i = 0; i < block.comp_count; ++i) r->result->velocity_sum += block.comp[i].velocity;
        for (size_t i = 0; i < block.pad_count; ++i) r->result->velocity_sum += block.pad[i].velocity;
    }
    return status;
}

static void check(int error) {
    if (error) abort();
}

static void *worker(void *arg) {
    Runner *r = arg;
    check(pthread_mutex_lock(&r->mutex));
    for (;;) {
        while (!r->pending && !r->stop) check(pthread_cond_wait(&r->changed, &r->mutex));
        if (r->stop) break;
        if (r->width == PLAN_ONLY) r->status = plan(r);
        else if (r->width == EMPTY_PASS) r->status = ARR_DONE;
        else r->status = consume(r);
        r->pending = false;
        check(pthread_cond_signal(&r->changed));
    }
    check(pthread_mutex_unlock(&r->mutex));
    /* Read our own stack before libc can reclaim pages during thread exit. */
    size_t clean = 0;
    while (clean < STACK_BYTES && r->stack[clean] == SENTINEL) ++clean;
    r->result->peak = STACK_BYTES - clean;
    return NULL;
}

/* The main thread owns every L1 object until the worker acknowledges it. */
static bool submit(Runner *r, int seed) {
    GeneratorOptions options = resolve_seed_options((uint32_t)seed, -1);
    options.simple_texture = false;
    options.pad_mode = 1u;
    MasterClockBus clock = init_master_clock_bus(options.tempo_bpm, arrangement_contract(&options));
    ChordArray score = {r->work->slots, 0, PLAN_SLOTS, true};
    /* Positive widths measure streaming from an already completed plan. */
    if (r->width > 0 && !build_and_mutate_progression(&options, &score)) return false;
    check(pthread_mutex_lock(&r->mutex));
    r->options = &options;
    r->clock = &clock;
    r->score = &score;
    r->pending = true;
    check(pthread_cond_signal(&r->changed));
    while (r->pending) check(pthread_cond_wait(&r->changed, &r->mutex));
    check(pthread_mutex_unlock(&r->mutex));
    if (r->width != EMPTY_PASS) {
        if (!score.count || score.count > PLAN_SLOTS || score.items != r->work->slots) return false;
        if (score.count > r->result->peak_slots) r->result->peak_slots = score.count;
    }
    return r->status == ARR_DONE;
}

static bool measure(int width, int seeds, HostStorage *work, Measurement *result) {
    /* Guard both ends of the supplied stack. */
    const size_t bytes = STACK_BYTES, page = (size_t)sysconf(_SC_PAGESIZE);
    unsigned char *base = mmap(NULL, bytes + 2 * page, PROT_NONE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (base == MAP_FAILED) return false;
    unsigned char *stack = base + page;
    check(mprotect(stack, bytes, PROT_READ | PROT_WRITE));
    memset(stack, SENTINEL, bytes);
    Runner runner = {.mutex = PTHREAD_MUTEX_INITIALIZER, .changed = PTHREAD_COND_INITIALIZER,
                     .width = width, .stack = stack, .work = work, .result = result};
    pthread_attr_t attr;
    pthread_t thread;
    check(pthread_attr_init(&attr));
    check(pthread_attr_setstack(&attr, stack, bytes));
    check(pthread_create(&thread, &attr, worker, &runner));
    check(pthread_attr_destroy(&attr));
    bool ok = true;
    for (int seed = 1; seed <= seeds; ++seed) {
        if (submit(&runner, seed)) continue;
        fprintf(stderr, "seed=%d width=%d status=%d\n", seed, width, runner.status);
        ok = false;
        break;
    }
    check(pthread_mutex_lock(&runner.mutex));
    runner.stop = true;
    check(pthread_cond_signal(&runner.changed));
    check(pthread_mutex_unlock(&runner.mutex));
    check(pthread_join(thread, NULL));
    check(pthread_cond_destroy(&runner.changed));
    check(pthread_mutex_destroy(&runner.mutex));
    check(munmap(base, bytes + 2 * page));
    return ok && result->peak && result->peak < bytes && (width <= 0 || result->blocks >= (size_t)seeds);
}

int main(int argc, char **argv) {
    char *end = NULL;
    long n = argc == 2 ? strtol(argv[1], &end, 10) : 2000;
    if (argc > 2 || (end && *end) || n < 1 || n > INT_MAX / 2) return 1;
    HostStorage *work = calloc(1, sizeof(*work));
    Measurement empty = {0}, l1 = {0}, runs[2] = {0};
    bool ok = work && measure(EMPTY_PASS, (int)n, work, &empty) &&
              measure(PLAN_ONLY, (int)n, work, &l1) &&
              measure(2, (int)n, work, &runs[0]) && measure(4, (int)n, work, &runs[1]);
    free(work);
    if (!ok || l1.peak_slots != runs[0].peak_slots || l1.peak_slots != runs[1].peak_slots ||
        runs[0].events != runs[1].events || runs[0].pad_events != runs[1].pad_events ||
        runs[0].velocity_sum != runs[1].velocity_sum) return 2;
    const size_t peak = runs[0].peak > runs[1].peak ? runs[0].peak : runs[1].peak;
    printf("{\"host_estimate\":true,\"seed_count\":%ld,\"songs\":%ld,\"pad_on\":true,"
           "\"l1_songs\":%ld,\"l1_workspace_bytes\":%zu,\"l1_stack_peak_bytes\":%zu,\"l1_peak_slots\":%zu,"
           "\"workspace_bytes\":%zu,\"stack_peak_bytes\":%zu,\"empty_peak_bytes\":%zu,\"runs\":[",
           n, 2 * n, n, PLAN_SLOTS * sizeof(ChordSpec), l1.peak, l1.peak_slots,
           sizeof(ArrangementStream), peak, empty.peak);
    for (int i = 0; i < 2; ++i)
        printf("%s{\"width\":%d,\"songs\":%ld,\"stack_peak_bytes\":%zu,\"blocks\":%zu,"
               "\"events\":%zu,\"pad_events\":%zu}", i ? "," : "", 2 + i * 2, n,
               runs[i].peak, runs[i].blocks, runs[i].events, runs[i].pad_events);
    puts("]}");
    return 0;
}
