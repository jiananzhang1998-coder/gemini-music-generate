import assert from 'node:assert/strict';

// Independent reader for the explicit-status SMF subset emitted by the workbench.
export function midiTracks(bytes: Uint8Array) {
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'MThd');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tracks = [];
  let cursor = 14;
  const varlen = () => {
    let value = 0, byte: number;
    do { byte = bytes[cursor++]; value = value * 128 + (byte & 127); } while (byte & 128);
    return value;
  };
  for (let index = 0; index < view.getUint16(10); index++) {
    assert.equal(String.fromCharCode(...bytes.slice(cursor, cursor + 4)), 'MTrk');
    const end = cursor + 8 + view.getUint32(cursor + 4);
    cursor += 8;
    let tick = 0;
    const messages: { tick: number; status: number; key: number; value?: number }[] = [];
    const meta: { tick: number; type: number; text: string }[] = [];
    while (cursor < end) {
      tick += varlen();
      const status = bytes[cursor++];
      if (status === 0xff) {
        const type = bytes[cursor++], size = varlen();
        meta.push({ tick, type, text: new TextDecoder().decode(bytes.subarray(cursor, cursor + size)) });
        cursor += size;
      } else {
        const key = bytes[cursor++];
        const value = (status & 0xf0) === 0xc0 ? undefined : bytes[cursor++];
        messages.push({ tick, status, key, value });
      }
    }
    assert.equal(cursor, end);
    tracks.push({ meta, messages });
  }
  assert.equal(cursor, bytes.length);
  return tracks;
}
