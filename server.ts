import next from 'next';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { parseCookie } from 'cookie';
import { decode } from 'next-auth/jwt';
import Doc from '@/server/models/Document';
import OrgMember from '@/server/models/OrgMember';
import connectDB from './server/db/mongoose';
import User from './server/models/User';

const app = next({ dev: process.env.NODE_ENV !== 'production' });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const server = express();
    const httpServer = createServer(server);
    const authSecret = process.env.NEXTAUTH_SECRET;
    if (!authSecret) {
      throw new Error('NEXTAUTH_SECRET is not defined');
    }
    const io = new Server(httpServer);
    server.all('/*splat', (req, res) => {
      handle(req, res);
    });
    httpServer.listen(3000, () => {
      console.log('server running on port 3000');
    });
    io.use(async (socket, done) => {
      const cookies = parseCookie(socket.handshake.headers.cookie || '');
      const sessionToken = cookies['authjs.session-token'];
      if (!sessionToken) {
        return done(new Error('Unauthorized'));
      }
      try {
        const token = await decode({
          token: sessionToken,
          secret: authSecret,
          salt: 'authjs.session-token',
        });
        if (!token || !token.sub) {
          return done(new Error('invalid token'));
        }
        socket.data.socketAuthId = token.sub;
        done();
      } catch {
        return done(new Error('try again'));
      }
    });
    io.on('connection', (socket) => {
      console.log('new user connected', socket.id);
      socket.on('join-document', async (documentId) => {
        try {
          await connectDB();
          const currentDoc = await Doc.findOne({ _id: documentId });
          if (!currentDoc) {
            console.log('document does not exists');
            return;
          }
          const isMember = await OrgMember.findOne({
            orgId: currentDoc.orgId,
            userId: socket.data.socketAuthId,
          });
          if (!isMember) {
            console.log('not member of this organization');
            return;
          }
          const currentUser = await User.findOne({
            _id: socket.data.socketAuthId,
          });
          if (!currentUser) {
            console.log(
              'user not found for socketAuthId',
              socket.data.socketAuthId
            );
            return;
          }
          socket.data.userName = currentUser.name;
          socket.join(documentId);
          socket.data.documentId = documentId;
          const joinedSockets = await io.in(documentId).fetchSockets();
          const activeMembers = joinedSockets.map((s) => ({
            userId: s.data.socketAuthId,
            name: s.data.userName,
          }));
          io.to(documentId).emit('presence-update', activeMembers);
          console.log('joined room', documentId);
        } catch (error) {
          return console.log('something went wrong in joining room', error);
        }
      });
      socket.on('disconnect', async () => {
        try {
          const roomName = socket.data.documentId;
          if (!roomName) {
            return;
          }
          const joinedSockets = await io.in(roomName).fetchSockets();
          const activeMembers = joinedSockets.map((s) => ({
            userId: s.data.socketAuthId,
            name: s.data.userName,
          }));
          io.to(roomName).emit('presence-update', activeMembers);
        } catch (error) {
          return console.log('something went wrong', error);
        }
      });
      socket.on('content-change', (data) => {
        socket.to(socket.data.documentId).emit('content-change', data);
      });
    });
  })
  .catch((error) => {
    console.log('Something went wrong', error);
  });
