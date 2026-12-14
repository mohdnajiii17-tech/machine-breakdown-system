-- =====================================================================
-- Factory Lock - demo seed data
-- Idempotent: uses ON CONFLICT DO NOTHING, safe to run repeatedly.
-- Demo password for every seeded user:  Demo@1234
-- Change a password with:  npm run db:set-password -- <userId> <newPassword>
-- =====================================================================

-- ---------------------------------------------------------------------
-- Users
-- bcrypt hash below is for the documented demo password: Demo@1234
-- ---------------------------------------------------------------------
insert into users (user_id, name, email, role, password_hash, skills, is_available, active_workload_count, assigned_machines)
values
  ('USR-OP-01',    'Alex Rivera',   'alex.operator@factory.com',    'OPERATOR',   '$2a$10$TovqMScoJuJupzsKd7RDJuq8pbEBzi7Zf6pTmimSHJXgTn.EkhB8G', '{}', true, 0, '{CNC-07,PRESS-02,ROBOT-01}'),
  ('USR-TECH-01',  'David Vance',   'david.vance@factory.com',      'TECHNICIAN', '$2a$10$TovqMScoJuJupzsKd7RDJuq8pbEBzi7Zf6pTmimSHJXgTn.EkhB8G', '{MECHANICAL,HYDRAULIC}', true, 0, '{CNC-07,PRESS-02}'),
  ('USR-TECH-02',  'Elena Rostova', 'elena.rostova@factory.com',    'TECHNICIAN', '$2a$10$TovqMScoJuJupzsKd7RDJuq8pbEBzi7Zf6pTmimSHJXgTn.EkhB8G', '{ELECTRICAL,PLC}', true, 0, '{ROBOT-01,CONVEYOR-04}'),
  ('USR-SUP-01',   'Marcus Brody',  'marcus.supervisor@factory.com','SUPERVISOR', '$2a$10$TovqMScoJuJupzsKd7RDJuq8pbEBzi7Zf6pTmimSHJXgTn.EkhB8G', '{EHS,INSPECTION,SAFETY}', true, 0, '{}'),
  ('USR-INS-01',   'Priya Nair',    'priya.inspector@factory.com',  'INSPECTOR',  '$2a$10$TovqMScoJuJupzsKd7RDJuq8pbEBzi7Zf6pTmimSHJXgTn.EkhB8G', '{EHS,INSPECTION,SAFETY}', true, 0, '{}'),
  ('USR-ADMIN-01', 'System Admin',  'admin@factory.com',            'ADMIN',      '$2a$10$TovqMScoJuJupzsKd7RDJuq8pbEBzi7Zf6pTmimSHJXgTn.EkhB8G', '{ALL}', true, 0, '{}')
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------
-- Machines
-- ---------------------------------------------------------------------
insert into machines (machine_id, name, category, line_location, criticality, status, digital_lock_active,
                      active_lock_id, active_lock_timestamp, active_lock_technician_id,
                      last_maintenance_date, total_breakdowns_count, health_score)
values
  ('CNC-07',      '5-Axis CNC Milling Lathe',            'CNC',      'Line 1 - Machine Shop',      'HIGH',   'AVAILABLE', false, null, null, null, now() - interval '15 days', 3, 78),
  ('PRESS-02',    '500-Ton Hydraulic Stamping Press',    'Press',    'Line 2 - Stamping Bay',      'HIGH',   'AVAILABLE', false, null, null, null, now() - interval '30 days', 4, 65),
  ('ROBOT-01',    'KUKA 6-Axis Welding Robotic Arm',     'Robotics', 'Line 3 - Automated Assembly','HIGH',   'AVAILABLE', false, null, null, null, now() - interval '5 days',  1, 92),
  ('CONVEYOR-04', 'Main Packaging Belt Conveyor',        'Conveyor', 'Line 4 - Packaging Depot',  'MEDIUM', 'AVAILABLE', false, null, null, null, now() - interval '40 days', 2, 84),
  ('MOLDING-09',  'Heavy Industrial Injection Molding Unit','Molding','Line 5 - Plastics Division','LOW',    'AVAILABLE', false, null, null, null, now() - interval '60 days', 1, 88)
on conflict (machine_id) do nothing;

-- ---------------------------------------------------------------------
-- Spare parts
-- ---------------------------------------------------------------------
insert into spare_parts (part_id, name, category, current_stock, min_stock_threshold, unit_cost,
                         compatible_machine_categories, bin_location)
values
  ('PRT-BRG-6205', 'High-Precision Roller Bearing 6205-2RS',           'Bearings',        8,  3, 145.00, '{CNC,Conveyor}',                          'Shelf A-12'),
  ('PRT-HYD-SEAL', 'Viton Heavy Duty Hydraulic Cylinder Seal Kit',     'Hydraulic Seals', 2,  4, 280.00, '{Press,Molding}',                         'Shelf B-04'),
  ('PRT-PLC-MOD',  'Siemens S7-1200 Digital I/O Expansion Module',     'PLC Modules',     5,  2, 620.00, '{Robotics,CNC}',                          'Cabinet E-01'),
  ('PRT-FUSE-30A', 'Fast-Acting Industrial Ceramic Fuse 30A 600V',     'Electrical Fuses',25, 10, 18.00, '{CNC,Press,Robotics,Conveyor,Molding}',   'Bin C-09'),
  ('PRT-BELT-V300','Reinforced Polymer Drive V-Belt V-300',           'Belts',           0,  2, 75.00, '{Conveyor}',                              'Rack D-02')
on conflict (part_id) do nothing;

-- ---------------------------------------------------------------------
-- Historical (closed) breakdowns
-- ---------------------------------------------------------------------
insert into breakdowns (breakdown_id, machine_id, reported_by, reported_symptom, symptom_label, notes,
                        calculated_priority_score, priority_tier, status, repeated_failure_flag, created_at, updated_at)
values
  ('BKD-HIST-101', 'CNC-07',   'USR-OP-01', 'VIBRATION', 'Excessive Shaft Vibration',  'Spindle vibrating above 4000 RPM during rough milling.', 78, 'HIGH',     'CLOSED', false, now() - interval '45 days', now() - interval '45 days'),
  ('BKD-HIST-102', 'CNC-07',   'USR-OP-01', 'NOISE',     'Unusual Grinding Noise',     'Grinding sound coming from main axis gearbox.',          70, 'HIGH',     'CLOSED', false, now() - interval '20 days', now() - interval '20 days'),
  ('BKD-HIST-103', 'PRESS-02', 'USR-OP-01', 'LEAKAGE',   'Hydraulic Fluid Seepage',    'Fluid dripping from main ram pressure manifold.',        82, 'CRITICAL', 'CLOSED', false, now() - interval '10 days', now() - interval '10 days')
on conflict (breakdown_id) do nothing;
