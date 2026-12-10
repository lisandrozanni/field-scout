import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMonitoringRecords1760000000001 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE monitoring_records (
        id uuid PRIMARY KEY,
        field_id integer NOT NULL REFERENCES fields (id),
        pest text NOT NULL,
        count integer NOT NULL CHECK (count BETWEEN 0 AND 50),
        observation text,
        photo_path text,
        captured_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX monitoring_records_field_captured_at_idx
      ON monitoring_records (field_id, captured_at DESC)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE monitoring_records');
  }
}
