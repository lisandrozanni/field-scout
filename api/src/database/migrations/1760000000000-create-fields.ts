import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFields1760000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE fields (
        id integer PRIMARY KEY,
        name text NOT NULL,
        crop text NOT NULL,
        geometry jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE fields');
  }
}
