from pathlib import Path
import struct
for p in (Path(__file__).parent.parent/'toolchain/node').rglob('*.so'):
    b=p.read_bytes()
    if b[4]!=2:continue
    off=struct.unpack_from('<Q',b,40)[0];size,count,names=struct.unpack_from('<HHH',b,58)
    sections=[struct.unpack_from('<IIQQQQIIQQ',b,off+i*size) for i in range(count)]
    ss=sections[names];strings=b[ss[4]:ss[4]+ss[5]]
    table={strings[s[0]:].split(b'\0',1)[0].decode():s for s in sections}
    ds=table['.dynstr'];dt=b[ds[4]:ds[4]+ds[5]];s=table['.dynamic'];needed=[]
    for i in range(s[4],s[4]+s[5],16):
        tag,value=struct.unpack_from('<qQ',b,i)
        if tag==1:needed.append(dt[value:].split(b'\0',1)[0].decode())
    print(p,needed,'node::Start=',b'_ZN4node5StartEiPPc\0' in dt,flush=True)
