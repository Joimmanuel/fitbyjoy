-- Migration: Move Assisted Dip Machine to Chest group, rename to Assisted Dip
UPDATE exercise_logs SET muscle_group = 'Chest', exercise_name = 'Assisted Dip' WHERE exercise_name = 'Assisted Dip Machine';
