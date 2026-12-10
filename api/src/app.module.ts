import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseOptions } from './database/data-source';
import { Field } from './fields/field.entity';
import { FieldsController } from './fields/fields.controller';

@Module({
  imports: [TypeOrmModule.forRoot(databaseOptions), TypeOrmModule.forFeature([Field])],
  controllers: [FieldsController],
})
export class AppModule {}
