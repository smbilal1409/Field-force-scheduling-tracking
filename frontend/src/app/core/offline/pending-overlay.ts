import { Job, JobAction } from '../models/job';
import { OutboxItem } from './outbox.service';

/**
 * While actions wait in the outbox, the server (or the service-worker cache) still returns the OLD
 * job state. Apply the queued actions on top so the worker sees what they actually did – e.g. a job
 * started offline shows as "In progress" with the Complete button.
 */
export function applyPending(job: Job, items: OutboxItem[]): Job {
  let j = job;
  for (const item of items.filter((i) => i.jobId === job.id && i.status === 'pending')) {
    switch (item.kind) {
      case 'start':
        j = { ...j, status: 'Started', startedAt: j.startedAt ?? new Date(item.createdAt).toISOString(), allowedActions: ['Complete', 'Fail'] as JobAction[] };
        break;
      case 'report': {
        const completes = item.form?.some((p) => p.name === 'complete' && 'value' in p && p.value === 'true');
        j = completes
          ? { ...j, hasReport: true, status: 'Completed', completedAt: new Date(item.createdAt).toISOString(), allowedActions: [] }
          : { ...j, hasReport: true };
        break;
      }
      case 'complete':
        j = { ...j, status: 'Completed', completedAt: new Date(item.createdAt).toISOString(), allowedActions: [] };
        break;
      case 'fail': {
        const reason = (item.json as { reason?: string } | undefined)?.reason ?? null;
        j = { ...j, status: 'Failed', failureReason: reason, completedAt: new Date(item.createdAt).toISOString(), allowedActions: [] };
        break;
      }
    }
  }
  return j;
}
