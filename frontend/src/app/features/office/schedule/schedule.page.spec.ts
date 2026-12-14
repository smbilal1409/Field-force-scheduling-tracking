import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Job } from '../../../core/models/job';
import { User } from '../../../core/models/user';
import { JobCommands } from '../jobs/job-commands.service';
import { JobsApi } from '../jobs/jobs.api';
import { StaffApi } from '../staff/staff.api';
import { SchedulePage } from './schedule.page';

const staff: User = {
  id: 1, fullName: 'Test Worker', email: 'worker@example.test',
  role: 'FieldStaff', phone: null, isActive: true, isOnDuty: false,
};

function assignedJob(id: number, windowStart: string, windowEnd: string): Job {
  return {
    id, title: 'Site inspection', description: null, scheduledDate: '2026-12-14',
    windowStart, windowEnd, priority: 'Normal', status: 'Assigned',
    assignedUserId: staff.id, assignedUserName: staff.fullName, failureReason: null,
    startedAt: null, completedAt: null, hasReport: false, isOverdue: false,
    rowVersion: 1, allowedActions: ['Assign'],
    site: {
      id: 1, name: 'Test Site', address: 'Test Street', city: 'Test City', latitude: 0,
      longitude: 0, accessNotes: null, customerId: 1, customerName: 'Test Customer',
      contactName: null, contactPhone: null,
    },
  };
}

async function renderSchedule(view: 'day' | 'week', jobs: Job[]): Promise<HTMLElement> {
  await TestBed.configureTestingModule({
    imports: [SchedulePage],
    providers: [
      provideRouter([]),
      provideNativeDateAdapter(),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ view, date: '2026-12-14' }) } } },
      { provide: JobsApi, useValue: { list: () => of({ items: jobs }) } },
      { provide: StaffApi, useValue: { list: () => of({ items: [staff] }) } },
      { provide: JobCommands, useValue: { changed$: NEVER } },
    ],
  }).compileComponents();
  vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

  const fixture = TestBed.createComponent(SchedulePage);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('schedule overlap indicator', () => {
  const overlapping = [
    assignedJob(1, '09:00:00', '10:00:00'),
    assignedJob(2, '09:30:00', '10:30:00'),
    assignedJob(3, '09:45:00', '11:00:00'),
  ];

  it('counts the staff member once when several jobs overlap in Day view', async () => {
    const page = await renderSchedule('day', overlapping);
    expect(page.querySelector('.conflict-pill')?.textContent).toContain('1 staff with overlapping jobs');
    expect(page.querySelectorAll('.tl-row .block')).toHaveLength(3);
  });

  it('omits the indicator for adjacent jobs that share a lane', async () => {
    const page = await renderSchedule('day', [
      assignedJob(1, '09:00:00', '10:00:00'),
      assignedJob(2, '10:00:00', '10:30:00'),
    ]);
    expect(page.querySelector('.conflict-pill')).toBeNull();
    expect(page.querySelectorAll('.tl-row .block')).toHaveLength(2);
  });

  it('keeps the Day-only indicator out of Week view', async () => {
    const page = await renderSchedule('week', overlapping);
    expect(page.querySelector('.conflict-pill')).toBeNull();
    expect(page.querySelectorAll('.wk-cell .mini')).toHaveLength(3);
  });
});
