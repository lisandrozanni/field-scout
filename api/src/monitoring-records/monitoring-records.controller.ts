import {
  BadRequestException,
  Body,
  Controller,
  FileTypeValidator,
  Get,
  HttpStatus,
  Param,
  ParseFilePipe,
  ParseIntPipe,
  Post,
  Req,
  Res,
  UnsupportedMediaTypeException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { CreateMonitoringRecordDto } from './create-monitoring-record.dto';
import { MonitoringRecordsService } from './monitoring-records.service';

const photoMimeType = /^image\/(?:jpeg|png|webp)$/;
const photoLimit = 8 * 1024 * 1024;

@Controller()
export class MonitoringRecordsController {
  constructor(private readonly monitoringRecords: MonitoringRecordsService) {}

  @Post('monitoring-records')
  @UseInterceptors(FileInterceptor('photo', {
    limits: { fileSize: photoLimit, files: 1 },
    fileFilter: (_request, file, accept) => {
      if (!photoMimeType.test(file.mimetype)) {
        accept(new BadRequestException('photo must be a JPEG, PNG, or WebP image'), false);
        return;
      }
      accept(null, true);
    },
  }))
  async create(
    @Body() body: CreateMonitoringRecordDto,
    @UploadedFile(new ParseFilePipe({
      fileIsRequired: false,
      validators: [new FileTypeValidator({ fileType: photoMimeType, overrideMimeType: true })],
    }))
    photo: Express.Multer.File | undefined,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    if (!request.is('multipart/form-data')) {
      throw new UnsupportedMediaTypeException('Expected multipart/form-data');
    }
    const { inserted, record } = await this.monitoringRecords.create(body, photo);
    response.status(inserted ? HttpStatus.CREATED : HttpStatus.OK).json(record);
  }

  @Get('fields/:id/monitoring-records')
  list(@Param('id', ParseIntPipe) fieldId: number) {
    return this.monitoringRecords.list(fieldId);
  }
}
