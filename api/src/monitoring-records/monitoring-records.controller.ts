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

const PHOTO_MIME_TYPE = /^image\/(?:jpeg|png|webp)$/;
const PHOTO_LIMIT_BYTES = 8 * 1024 * 1024;

const PhotoUploadInterceptor = FileInterceptor('photo', {
  limits: { fileSize: PHOTO_LIMIT_BYTES, files: 1 },
  fileFilter: (_request, file, accept) => {
    if (!PHOTO_MIME_TYPE.test(file.mimetype)) {
      accept(new BadRequestException('photo must be a JPEG, PNG, or WebP image'), false);
      return;
    }
    accept(null, true);
  },
});

const optionalPhotoPipe = new ParseFilePipe({
  fileIsRequired: false,
  validators: [new FileTypeValidator({ fileType: PHOTO_MIME_TYPE, overrideMimeType: true })],
});

@Controller()
export class MonitoringRecordsController {
  constructor(private readonly monitoringRecords: MonitoringRecordsService) {}

  @Post('monitoring-records')
  @UseInterceptors(PhotoUploadInterceptor)
  async create(
    @Body() body: CreateMonitoringRecordDto,
    @UploadedFile(optionalPhotoPipe)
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
