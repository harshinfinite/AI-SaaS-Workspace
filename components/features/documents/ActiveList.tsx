'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export interface PresenceMember {
  userId: string;
  name: string;
}

interface ActiveListProps {
  members: PresenceMember[];
}

const ActiveList = ({ members }: ActiveListProps) => {
  const [listOpen, setListOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => setListOpen((prev) => !prev)}
      >{`Online ${members.length}`}</Button>
      {listOpen && (
        <ul>
          {members.map((member) => (
            <li key={member.userId}>{member.name}</li>
          ))}
        </ul>
      )}
    </>
  );
};

export default ActiveList;
