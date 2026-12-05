import { auth } from '@/auth';
import z from 'zod';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import connectDB from '@/server/db/mongoose';
import OrgMember from '@/server/models/OrgMember';
import { canEditContent } from '@/lib/permission';
import Doc, { IContributor } from '@/server/models/Document';
import { versionMessageSchema } from '@/lib/validations/version';
import User from '@/server/models/User';
import DocVersion from '@/server/models/DocVersion';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const session = await auth();
    if (!session || !session.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await context.params;
    const currentCookies = await cookies();
    const activeOrgId = currentCookies.get('activeOrgId')?.value;
    if (!activeOrgId) {
      return NextResponse.json(
        { message: 'NO active Organization selected' },
        { status: 400 }
      );
    }
    await connectDB();
    const membership = await OrgMember.findOne({
      userId: session.user.id,
      orgId: activeOrgId,
    });
    if (!membership) {
      return NextResponse.json(
        { message: 'Not member of this organization' },
        { status: 403 }
      );
    }
    const orgPermission = canEditContent(membership.role);
    if (!orgPermission) {
      return NextResponse.json(
        { message: 'No permission to edit content' },
        { status: 403 }
      );
    }
    const curDoc = await Doc.findOne({ _id: id, orgId: activeOrgId });
    if (!curDoc) {
      return NextResponse.json(
        { message: 'Document not found' },
        { status: 404 }
      );
    }
    const isAuthor = curDoc.authorId.toString() === session.user.id;
    const isContributor = curDoc.contributors.some(
      (contributor: IContributor) =>
        contributor.userId.toString() === session.user?.id
    );
    const hasEditAccess = (isAuthor || isContributor) && orgPermission;
    if (!hasEditAccess) {
      return NextResponse.json(
        { message: 'NO permission to edit content' },
        { status: 403 }
      );
    }
    const body = await request.json().catch(() => ({}));
    const result = versionMessageSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { message: z.treeifyError(result.error) },
        { status: 400 }
      );
    }
    const newVersion = await DocVersion.create({
      documentId: id,
      orgId: activeOrgId,
      userId: session.user?.id,
      content: curDoc.content,
      message: result.data.message,
    });
    return NextResponse.json(
      { message: 'version saved', version: newVersion },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { message: 'something went wrong' },
      { status: 500 }
    );
  }
}
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const session = await auth();
    if (!session || !session.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await context.params;
    const currentCookies = await cookies();
    const activeOrgId = currentCookies.get('activeOrgId')?.value;
    if (!activeOrgId) {
      return NextResponse.json(
        { message: 'NO active organization selected' },
        { status: 400 }
      );
    }
    await connectDB();
    const membership = await OrgMember.findOne({
      userId: session.user.id,
      orgId: activeOrgId,
    });
    if (!membership) {
      return NextResponse.json(
        { message: 'Not member of this Organization' },
        { status: 403 }
      );
    }
    const curDoc = await Doc.findOne({ _id: id, orgId: activeOrgId });
    if (!curDoc) {
      return NextResponse.json(
        { message: 'Document not found' },
        { status: 404 }
      );
    }
    const versionList = await DocVersion.find({
      orgId: activeOrgId,
      documentId: id,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .select('-content')
      .populate('userId', 'name');
    return NextResponse.json({ versions: versionList }, { status: 200 });
  } catch {
    return NextResponse.json(
      { message: 'Something went wrong' },
      { status: 500 }
    );
  }
}
