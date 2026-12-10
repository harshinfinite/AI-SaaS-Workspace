import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { cookies } from 'next/headers';
import connectDB from '@/server/db/mongoose';
import OrgMember from '@/server/models/OrgMember';
import { canEditContent } from '@/lib/permission';
import Doc from '@/server/models/Document';
import { IContributor } from '@/server/models/Document';
import DocVersion from '@/server/models/DocVersion';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; versionId: string }> }
): Promise<NextResponse> {
  try {
    const session = await auth();
    if (!session || !session.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const { id, versionId } = await context.params;
    const currentCookies = await cookies();
    const activeOrgId = currentCookies.get('activeOrgId')?.value;
    if (!activeOrgId) {
      return NextResponse.json(
        { message: 'No active organization selected' },
        { status: 400 }
      );
    }
    await connectDB();
    const membership = await OrgMember.findOne({
      orgId: activeOrgId,
      userId: session.user.id,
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
    const curDocVersion = await DocVersion.findOne({
      _id: versionId,
      documentId: id,
      orgId: activeOrgId,
    });
    if (!curDocVersion) {
      return NextResponse.json(
        { message: 'version not found' },
        { status: 404 }
      );
    }
    await DocVersion.create({
      documentId: id,
      orgId: activeOrgId,
      userId: session.user.id,
      message: 'Backup before Restore',
      content: curDoc.content,
    });
    const updatedDoc = await Doc.findByIdAndUpdate(
      id,
      { content: curDocVersion.content },
      { returnDocument: 'after' }
    );
    return NextResponse.json(
      { message: 'version restored', updatedDoc: updatedDoc },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: 'Something went wrong!' },
      { status: 500 }
    );
  }
}
