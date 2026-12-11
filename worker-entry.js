/**
 * Cloudflare Worker entry point.
 *
 * OpenNext generates .open-next/worker.js with only a fetch handler, so a
 * Cron Trigger has nothing to call and scheduled work never runs on Cloudflare.
 * (instrumentation.js runs the periodic GSC sync, but it bails out when
 * DATABASE_DRIVER === 'd1', which is exactly the Cloudflare deployment.)
 *
 * This wraps the generated worker and adds scheduled(), keeping fetch and the
 * Durable Object exports untouched. Which routes each schedule runs lives in
 * cron-routes.js.
 *
 * The scheduled handler calls OpenNext's fetch() with the cron env and ctx.
 * That is what installs the D1 request context. Do not await a service binding
 * back into this same Worker: the scheduled invocation deadlocks and the sync
 * route never runs.
 */
import worker from "./.open-next/worker.js";
import { runCron } from "./cron-routes.js";

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

export default {
	fetch: worker.fetch,

	async scheduled(controller, env, ctx) {
		// Call OpenNext's fetch directly. Awaiting WORKER_SELF_REFERENCE.fetch()
		// here deadlocks: that binding is this same Worker, and a scheduled
		// invocation that waits on itself never reaches the cron route.
		// OpenNext's fetch sets up the D1 request context from env and ctx.
		await runCron(controller.cron, { fetchFn: worker.fetch, env, ctx });
	},
};
