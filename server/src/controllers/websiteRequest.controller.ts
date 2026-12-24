import { Request, Response } from 'express';
import { AuditAction, WebsiteRequestKind, WebsiteRequestStatus } from '@prisma/client';
import prisma from '../lib/prisma';
import {
  sendCreated,
  sendError,
  sendNotFound,
  sendPaginatedSuccess,
  sendSuccess,
  sendValidationError,
} from '../utils/apiResponse';
import { limitFrom, pageFrom } from '../utils/queryNumbers';
import { isFromProgram, readWebsiteRequest } from '../utils/websiteRequests';

const LONGEST_NOTES = 2000;

/** One of the values, or undefined when it isn't given or isn't one */
const oneOf = <T extends string>(values: Record<string, T>, value: unknown): T | undefined =>
  Object.values(values).find((one) => one === value);

/**
 * A visitor sent one of the website's forms (public). Answers only that it
 * arrived: never what is kept, or that someone has sent one before.
 */
export async function createWebsiteRequest(req: Request, res: Response): Promise<void> {
  try {
    if (isFromProgram(req.body)) {
      sendCreated(res);
      return;
    }

    const { details, errors } = readWebsiteRequest(req.body);
    if (errors) {
      sendValidationError(res, errors);
      return;
    }

    if (details.planCode) {
      const plan = await prisma.licenseTierConfig.findFirst({
        where: { code: details.planCode, isActive: true, archivedAt: null },
        select: { id: true },
      });
      if (!plan) {
        sendValidationError(res, { planCode: ['Choose a plan from the list'] });
        return;
      }
    }

    await prisma.websiteRequest.create({ data: details });
    sendCreated(res);
  } catch (error) {
    // Sent again after a lost answer: it is already here
    if ((error as { code?: string }).code === 'P2002') {
      sendCreated(res);
      return;
    }
    // Only the kind of error: Prisma's text can hold the visitor's details
    console.error('Website request error:', (error as { code?: string }).code ?? (error as Error).name);
    sendError(res, 'Your details could not be saved. Please try again.', 500);
  }
}

/**
 * The requests, newest first (?status=, ?kind=, ?search=)
 */
export async function getWebsiteRequests(req: Request, res: Response): Promise<void> {
  try {
    const page = pageFrom(req.query.page);
    const limit = limitFrom(req.query.limit, 20);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where = {
      status: oneOf(WebsiteRequestStatus, req.query.status),
      kind: oneOf(WebsiteRequestKind, req.query.kind),
      ...(search
        ? {
            OR: ['name', 'pharmacyName', 'phone', 'email', 'town'].map((field) => ({
              [field]: { contains: search, mode: 'insensitive' as const },
            })),
          }
        : {}),
    };

    const [requests, total] = await Promise.all([
      prisma.websiteRequest.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { pharmacy: { select: { id: true, name: true } } },
      }),
      prisma.websiteRequest.count({ where }),
    ]);

    sendPaginatedSuccess(res, requests, page, limit, total);
  } catch (error) {
    console.error('Get website requests error:', error);
    sendError(res, 'Failed to fetch the requests', 500);
  }
}

/** How many nobody has looked at yet: the number beside Requests in the menu */
export async function countNewWebsiteRequests(_req: Request, res: Response): Promise<void> {
  try {
    sendSuccess(res, { count: await prisma.websiteRequest.count({ where: { status: WebsiteRequestStatus.NEW } }) });
  } catch (error) {
    console.error('Count website requests error:', error);
    sendError(res, 'Failed to count the requests', 500);
  }
}

export async function getWebsiteRequest(req: Request, res: Response): Promise<void> {
  try {
    const request = await prisma.websiteRequest.findUnique({
      where: { id: req.params.id },
      include: { pharmacy: { select: { id: true, name: true } } },
    });
    if (!request) {
      sendNotFound(res, 'Request');
      return;
    }
    sendSuccess(res, request);
  } catch (error) {
    console.error('Get website request error:', error);
    sendError(res, 'Failed to fetch the request', 500);
  }
}

/**
 * What our side adds: its status, our notes, and the pharmacy added from it.
 * What the visitor typed stays as it was.
 */
export async function updateWebsiteRequest(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { status, staffNotes, pharmacyId } = req.body ?? {};

    const existing = await prisma.websiteRequest.findUnique({ where: { id } });
    if (!existing) {
      sendNotFound(res, 'Request');
      return;
    }

    const data: { status?: WebsiteRequestStatus; staffNotes?: string | null; pharmacyId?: string } = {};
    if (status !== undefined) {
      data.status = oneOf(WebsiteRequestStatus, status);
      if (!data.status) {
        sendError(res, 'Choose a status from the list', 400);
        return;
      }
    }
    if (staffNotes !== undefined) {
      const notes = typeof staffNotes === 'string' ? staffNotes.trim() : '';
      if (notes.length > LONGEST_NOTES) {
        sendError(res, `Use at most ${LONGEST_NOTES} characters in the notes`, 400);
        return;
      }
      data.staffNotes = notes || null;
    }
    if (pharmacyId !== undefined) {
      const pharmacy = await prisma.pharmacy.findUnique({ where: { id: String(pharmacyId) }, select: { id: true } });
      if (!pharmacy) {
        sendError(res, 'Pharmacy not found', 400);
        return;
      }
      data.pharmacyId = pharmacy.id;
    }

    const request = await prisma.websiteRequest.update({
      where: { id },
      data,
      include: { pharmacy: { select: { id: true, name: true } } },
    });

    // The visitor's details stay out of the audit log, which outlives a deleted request
    if (request.status !== existing.status || request.pharmacyId !== existing.pharmacyId) {
      await prisma.auditLog.create({
        data: {
          action: AuditAction.UPDATE,
          entityType: 'WebsiteRequest',
          entityId: id,
          adminUserId: req.user?.id,
          description: `Website request: ${request.status.toLowerCase()}`,
          previousValue: { status: existing.status, pharmacyId: existing.pharmacyId },
          newValue: { status: request.status, pharmacyId: request.pharmacyId },
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
        },
      });
    }

    sendSuccess(res, request, 'Request saved');
  } catch (error) {
    console.error('Update website request error:', error);
    sendError(res, 'Failed to save the request', 500);
  }
}

/** For someone who asks for their details to be deleted, and for junk */
export async function deleteWebsiteRequest(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { count } = await prisma.websiteRequest.deleteMany({ where: { id } });
    if (count === 0) {
      sendNotFound(res, 'Request');
      return;
    }

    await prisma.auditLog.create({
      data: {
        action: AuditAction.DELETE,
        entityType: 'WebsiteRequest',
        entityId: id,
        adminUserId: req.user?.id,
        description: 'Deleted a website request',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    sendSuccess(res, null, 'Request deleted');
  } catch (error) {
    console.error('Delete website request error:', error);
    sendError(res, 'Failed to delete the request', 500);
  }
}

export default {
  createWebsiteRequest,
  getWebsiteRequests,
  countNewWebsiteRequests,
  getWebsiteRequest,
  updateWebsiteRequest,
  deleteWebsiteRequest,
};
