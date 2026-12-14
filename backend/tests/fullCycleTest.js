/**
 * End-to-end workflow test.
 *
 * Run against the in-memory fallback store:
 *   node backend/tests/fullCycleTest.js
 *
 * Run against Postgres by setting DATABASE_URL (and running `npm run db:init` first).
 */
import app from '../app.js';
import { fallbackStore } from '../config/db.js';
import { closePool, isPgActive, query } from '../config/pg.js';

const results = [];
let failures = 0;

function check(condition, label, detail = '') {
  if (condition) {
    results.push(`PASS  ${label}`);
    console.log(`PASS  ${label}`);
  } else {
    failures += 1;
    results.push(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
    console.error(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const { port } = server.address();
const base = `http://127.0.0.1:${port}/api`;

async function api(method, path, { token, body, demoUser } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (demoUser) {
    headers['x-demo-user-id'] = demoUser.userId;
    headers['x-demo-role'] = demoUser.role;
  }

  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email, password = 'Demo@1234') {
  const res = await api('POST', '/auth/login', { body: { email, password } });
  return res;
}

const PASS_CHECKLIST = [
  { id: 'I-01', verified: true, note: 'Guards reinstalled' },
  { id: 'I-02', verified: true, note: 'Tools removed' },
  { id: 'I-03', verified: true, note: 'Zero energy verified' },
  { id: 'I-04', verified: true, note: 'Area clear' },
  { id: 'I-05', verified: true, note: 'Jog test passed' }
];

try {
  console.log('\n=== Authentication ===');
  const opLogin = await login('alex.operator@factory.com');
  check(opLogin.status === 200 && opLogin.data.user.role === 'OPERATOR', 'operator password login');
  const techLogin = await login('david.vance@factory.com');
  check(techLogin.status === 200 && techLogin.data.user.role === 'TECHNICIAN', 'technician password login');
  const supLogin = await login('marcus.supervisor@factory.com');
  check(supLogin.status === 200 && supLogin.data.user.role === 'SUPERVISOR', 'supervisor password login');
  const insLogin = await login('priya.inspector@factory.com');
  check(insLogin.status === 200 && insLogin.data.user.role === 'INSPECTOR', 'inspector password login');
  const adminLogin = await login('admin@factory.com');
  check(adminLogin.status === 200 && adminLogin.data.user.role === 'ADMIN', 'admin password login');

  const badLogin = await login('alex.operator@factory.com', 'WrongPassword!');
  check(badLogin.status === 401, 'wrong password is rejected');

  const demoAttempt = await api('GET', '/machines', {
    demoUser: { userId: 'USR-OP-01', role: 'OPERATOR' }
  });
  check(demoAttempt.status === 401, 'demo headers are rejected when DEMO_MODE is not true');

  const opToken = opLogin.data.token;
  const techToken = techLogin.data.token;
  const supToken = supLogin.data.token;
  const insToken = insLogin.data.token;

  console.log('\n=== Report -> lock ===');
  const machineId = 'CNC-07';
  const report = await api('POST', '/breakdowns', {
    token: opToken,
    body: {
      machineId,
      reportedSymptom: 'VIBRATION',
      notes: 'E2E test: spindle vibration at 4000 RPM.'
    }
  });
  check(report.status === 201, 'operator reports breakdown', JSON.stringify(report.data));
  check(report.data.breakdown?.status === 'LOCKED', 'breakdown ticket is LOCKED');
  check(report.data.machineStatus === 'MAINTENANCE_LOCKED', 'machine is MAINTENANCE_LOCKED');
  check(report.data.digitalLock?.active === true, 'digital safety lock is active');
  const breakdownId = report.data.breakdown?.breakdownId;

  const duplicate = await api('POST', '/breakdowns', {
    token: opToken,
    body: { machineId, reportedSymptom: 'NOISE', notes: 'Duplicate attempt' }
  });
  check(duplicate.status === 409 && duplicate.data.error === 'MACHINE_LOCKED', 'duplicate report on locked machine is rejected');

  console.log('\n=== Assign ===');
  const opAssign = await api('POST', '/job-cards/assign', {
    token: opToken,
    body: { breakdownId, technicianId: 'USR-TECH-01' }
  });
  check(opAssign.status === 403, 'operator cannot assign a technician');

  const assign = await api('POST', '/job-cards/assign', {
    token: supToken,
    body: { breakdownId, technicianId: 'USR-TECH-01' }
  });
  check(assign.status === 201, 'supervisor assigns technician', JSON.stringify(assign.data));
  check(assign.data.machineStatus === 'TECHNICIAN_ASSIGNED', 'machine is TECHNICIAN_ASSIGNED');
  const jobId = assign.data.jobCard?.jobId;

  console.log('\n=== Inspection authorization ===');
  const opApprove = await api('POST', `/job-cards/${jobId}/inspection`, {
    token: opToken,
    body: { passed: true, checklistResults: PASS_CHECKLIST, supervisorPin: '1910' }
  });
  check(opApprove.status === 403, 'operator cannot approve an inspection');

  const supApprove = await api('POST', `/job-cards/${jobId}/inspection`, {
    token: supToken,
    body: { passed: true, checklistResults: PASS_CHECKLIST, supervisorPin: '1910' }
  });
  check(supApprove.status === 403, 'supervisor cannot approve an inspection');

  // Temporarily give the assigned technician an INSPECTOR token so the
  // self-approval guard itself (not just the role gate) is exercised.
  const techUser = fallbackStore.users.find((user) => user.userId === 'USR-TECH-01');
  if (isPgActive()) {
    await query("update users set role = 'INSPECTOR', updated_at = now() where user_id = 'USR-TECH-01'");
  } else {
    techUser.role = 'INSPECTOR';
  }
  const selfLogin = await login('david.vance@factory.com');
  if (isPgActive()) {
    await query("update users set role = 'TECHNICIAN', updated_at = now() where user_id = 'USR-TECH-01'");
  } else {
    techUser.role = 'TECHNICIAN';
  }
  check(
    selfLogin.status === 200 && selfLogin.data.user.role === 'INSPECTOR',
    'temporary inspector token issued for self-approval test'
  );
  const selfToken = selfLogin.data.token;

  const selfApprove = await api('POST', `/job-cards/${jobId}/inspection`, {
    token: selfToken,
    body: { passed: false, notes: 'Self approval attempt', supervisorPin: '1910' }
  });
  check(
    selfApprove.status === 403 && selfApprove.data.error === 'SELF_APPROVAL_FORBIDDEN',
    'technician who did the repair cannot approve their own work'
  );

  console.log('\n=== Repair ===');
  const start = await api('PUT', `/job-cards/${jobId}/stage`, {
    token: techToken,
    body: { stage: 'START', findingsText: 'Spindle bearing play detected.' }
  });
  check(start.status === 200 && start.data.machineStatus === 'UNDER_MAINTENANCE', 'technician starts repair');

  const complete = await api('PUT', `/job-cards/${jobId}/stage`, {
    token: techToken,
    body: {
      stage: 'COMPLETED',
      actionTakenText: 'Replaced spindle bearing and re-torqued housing.',
      checklistResults: [{ checkId: 'CHK-01', passed: true }]
    }
  });
  check(complete.status === 200 && complete.data.machineStatus === 'INSPECTION_REQUIRED', 'technician completes repair');

  console.log('\n=== Inspect: reject then pass ===');
  const badPin = await api('POST', `/job-cards/${jobId}/inspection`, {
    token: insToken,
    body: { passed: true, checklistResults: PASS_CHECKLIST, supervisorPin: '0000' }
  });
  check(badPin.status === 403 && badPin.data.error === 'INVALID_INSPECTION_PIN', 'wrong inspection PIN is rejected');

  const incomplete = await api('POST', `/job-cards/${jobId}/inspection`, {
    token: insToken,
    body: {
      passed: true,
      checklistResults: [{ id: 'I-01', verified: false }],
      supervisorPin: '1910'
    }
  });
  check(incomplete.status === 400 && incomplete.data.error === 'INCOMPLETE_CHECKLIST', 'passing with an incomplete checklist is rejected');

  const reject = await api('POST', `/job-cards/${jobId}/inspection`, {
    token: insToken,
    body: {
      passed: false,
      notes: 'Guard bolts were loose. Re-work required.',
      checklistResults: [],
      supervisorPin: '1910'
    }
  });
  check(reject.status === 200 && reject.data.machineStatus === 'UNDER_MAINTENANCE', 'inspector rejects inspection');

  const jobsAfterReject = await api('GET', '/job-cards', { token: insToken });
  const rejectedJob = jobsAfterReject.data.find((job) => job.jobId === jobId);
  check(rejectedJob?.jobStage === 'ACTION', 'rejected job returns to ACTION stage');

  const recomplete = await api('PUT', `/job-cards/${jobId}/stage`, {
    token: techToken,
    body: { stage: 'COMPLETED', actionTakenText: 'Re-torqued guard bolts.' }
  });
  check(recomplete.status === 200 && recomplete.data.machineStatus === 'INSPECTION_REQUIRED', 'technician re-completes after rejection');

  const pass = await api('POST', `/job-cards/${jobId}/inspection`, {
    token: insToken,
    body: {
      passed: true,
      notes: 'All guards secure, zero energy verified, jog test passed.',
      checklistResults: PASS_CHECKLIST,
      supervisorPin: '1910'
    }
  });
  check(pass.status === 200, 'inspector passes inspection', JSON.stringify(pass.data));
  check(pass.data.machineStatus === 'AVAILABLE', 'machine returns to AVAILABLE (Running)');
  check(pass.data.digitalLockActive === false, 'digital safety lock is released');

  console.log('\n=== Final state ===');
  const machine = await api('GET', `/machines/${machineId}`, { token: insToken });
  check(machine.data.machine?.status === 'AVAILABLE', 'machine persisted as AVAILABLE');
  check(machine.data.machine?.digitalLockActive === false, 'machine lock persisted as released');

  const tickets = await api('GET', '/breakdowns', { token: insToken });
  const closed = tickets.data.find((ticket) => ticket.breakdownId === breakdownId);
  check(closed?.status === 'CLOSED', 'breakdown ticket is CLOSED');

  const jobs = await api('GET', '/job-cards', { token: insToken });
  const passedJob = jobs.data.find((job) => job.jobId === jobId);
  check(passedJob?.supervisorInspection?.passed === true, 'job card records a passed inspection');

  console.log('\n=== Audit trail ===');
  const audit = await api('GET', '/audit', { token: insToken });
  const actions = audit.data.map((entry) => entry.actionType);
  const requiredActions = [
    'BREAKDOWN_REPORTED',
    'SOFTWARE_LOCK_ENGAGED',
    'TECHNICIAN_ASSIGNED',
    'JOB_STAGE_UPDATED',
    'SAFETY_INSPECTION_REJECTED',
    'SAFETY_INSPECTION_PASSED',
    'SOFTWARE_LOCK_RELEASED'
  ];
  for (const action of requiredActions) {
    check(actions.includes(action), `audit log contains ${action}`);
  }

  console.log('\n=== Notifications ===');
  const supNotifications = await api('GET', '/notifications', { token: supToken });
  check(
    (supNotifications.data.notifications || []).some((n) => n.type === 'BREAKDOWN_REPORTED'),
    'supervisor receives breakdown notification'
  );
  check(
    (supNotifications.data.notifications || []).some((n) => n.type === 'INSPECTION_PASSED'),
    'supervisor receives inspection-passed notification'
  );

  const techNotifications = await api('GET', '/notifications', { token: techToken });
  check(
    (techNotifications.data.notifications || []).some((n) => n.type === 'TECHNICIAN_ASSIGNED'),
    'technician receives assignment notification'
  );
  check(
    (techNotifications.data.notifications || []).some((n) => n.type === 'INSPECTION_REJECTED'),
    'technician receives inspection-rejected notification'
  );

  const insNotifications = await api('GET', '/notifications', { token: insToken });
  check(
    (insNotifications.data.notifications || []).some((n) => n.type === 'REPAIR_COMPLETED'),
    'inspector receives repair-completed notification'
  );

  const firstUnread = (techNotifications.data.notifications || []).find((n) => !n.isRead);
  if (firstUnread) {
    const markRead = await api('PUT', `/notifications/${firstUnread.notificationId}/read`, { token: techToken });
    check(markRead.status === 200 && markRead.data.notification?.isRead === true, 'notification can be marked read');
  } else {
    check(false, 'notification can be marked read', 'no unread notification found');
  }

  console.log('\n=== Machine history ===');
  const history = await api('GET', `/machines/${machineId}/history`, { token: insToken });
  check(history.status === 200, 'machine history endpoint responds');
  check(
    (history.data.breakdowns || []).some((item) => item.breakdownId === breakdownId),
    'history includes the test breakdown'
  );
  check(history.data.stats?.totalBreakdowns >= 1, 'history returns downtime statistics');
} catch (err) {
  failures += 1;
  console.error('\nUnexpected test error:', err);
} finally {
  await new Promise((resolve) => server.close(resolve));
  await closePool();
}

console.log(`\n=== Summary: ${results.filter((r) => r.startsWith('PASS')).length} passed, ${failures} failed ===`);
if (failures > 0) process.exitCode = 1;
