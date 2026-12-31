"""Verify original FIND/47 photographs. Copy every photograph without resampling or re-encoding."""
from zipfile import ZipFile
from pathlib import Path
from io import BytesIO
from collections import Counter
from PIL import Image
from coordinates import out,readcsv
from sources import get,stash

def publish():
    target=out/'photo'
    target.mkdir(exist_ok=True)
    dimensions=Counter()
    with ZipFile(stash/'landscapes.zip') as z:
        files={Path(s).stem:s for s in z.namelist() if '/photo/' in s and s.endswith('.jpg')}
        print(len(files),'files')
        bad=[]
        for row in readcsv('find47.csv'):
            id=row['id']
            if id in files:data=z.read(files[id])
            else:
                src=get((f'photo/{id}.jpg',f'https://raw.githubusercontent.com/code4fukui/find47/main/photo/{id}.jpg'))
                if not src:bad.append(id);continue
                data=src.read_bytes()
            try:
                with Image.open(BytesIO(data)) as im:
                    im.load()
                    area=im.size
                    assert im.format in ['JPEG','PNG'] and im.width>=480
                    ext='png' if im.format=='PNG' else 'jpg'
                    dimensions[area]+=1
            except Exception as err:bad.append((id,str(err)));continue
            path=target/f'{id}.{ext}'
            if not path.exists() or path.read_bytes()!=data:path.write_bytes(data)
    print(sum(dimensions.values()),'verified',dimensions.most_common(6),'invalid',len(bad),bad[:15])
if __name__=='__main__':publish()
