"""Bounded, packet-aware transmit queue for the Bluetooth TNC."""
from collections import deque
class PacketTx:
 def __init__(self):self.pending=deque();self.current=None;self.index=0;self.retries=0;self.waiting=False;self.sentAt=0;self.readyAt=0;self.dropped=0;self.retried=0
 def __bool__(self):return self.current is not None or bool(self.pending)
 def __len__(self):return len(self.pending)+(self.current is not None)
 def clear(self):self.pending.clear();self.current=None;self.waiting=False;self.index=0
 def add(self,packet,now):
  if len(self)>=128:return False
  parts=[]
  for i,pos in enumerate(range(0,len(packet),50)):
   part=packet[pos:pos+50];parts.append(bytes([i|64|(128 if pos+len(part)==len(packet) else 0)])+part+b'\x00')
  self.pending.append((now,parts));return True
 def expire(self,now):
  # Expiration must run even when a busy radio prevents next() from being called.
  while self.pending and now-self.pending[0][0]>20:self.pending.popleft();self.dropped+=1
  if self.current is not None and not self.waiting and now-self.current[0]>20:self.current=None;self.index=0;self.dropped+=1
 def next(self,now):
  if self.waiting or now<self.readyAt:return None
  if self.current is None:
   while self.pending and now-self.pending[0][0]>20:self.pending.popleft();self.dropped+=1
   if not self.pending:return None
   self.current=self.pending.popleft();self.index=0;self.retries=0
  if now-self.current[0]>20:self.current=None;self.dropped+=1;return None
  self.waiting=True;self.sentAt=now;return self.current[1][self.index]
 def ack(self,status,now):
  if not self.waiting:return 'unsolicited'
  self.waiting=False
  if status==0:
   self.index+=1
   if self.index==len(self.current[1]):self.current=None;self.readyAt=now+1.0
   return 'accepted'
  if status==6 and self.retries<3 and now-self.current[0]<20:
   self.retries+=1;self.retried+=1;self.index=0;self.readyAt=now+1.5
   return 'retry'
  self.current=None;self.dropped+=1;self.readyAt=now+1.5;return 'dropped'

class RadioGate:
 """Require fresh status and a quiet channel before starting a packet."""
 def __init__(self):self.updated=None;self.quietSince=None;self.blocked=True
 def update(self,now,blocked):
  self.updated=now;self.blocked=blocked
  if blocked:self.quietSince=None
  elif self.quietSince is None:self.quietSince=now
 def allows(self,now,starting=True):
  return self.updated is not None and 0<=now-self.updated<=0.35 and not self.blocked and (not starting or self.quietSince is not None and now-self.quietSince>=0.3)
