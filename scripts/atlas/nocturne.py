"""2016 NASA Earth Observatory night-light intensities, tile-aligned numeric samples."""
import zlib, json
import rasterio
from scipy.ndimage import map_coordinates, gaussian_filter
from sources import stash,get
from coordinates import out,np

url='https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/BlackMarble_2016_D1_geo_gray.tif'

def build():
    src=get(('viirs-2016-D1.tif',url))
    with rasterio.open(src)as ds:
        assert ds.shape==(21600,21600) and ds.bounds.left==90 and ds.bounds.top==90
        origin=ds.window(111,13,159,52).round_lengths().round_offsets()
        data=ds.read(1,window=origin)
    tiles=json.loads((out/'terrain.json').read_bytes())
    for z,series in tiles.items():
        if int(z)>10:continue
        step=2**(8-int(z))
        # Integrate across the footprint of a texel rather than losing thin lines of light to a single point sample.
        source=gaussian_filter(data.astype('float32'),step*.59) if int(z)<10 else data
        folder=out/'lights'/z
        folder.mkdir(exist_ok=True,parents=True)
        for x,y in series:
            delta=np.arange(514)-.5
            lon=(x*512+delta)*step*360/65536-180
            lat=np.rad2deg(np.arctan(np.sinh(np.pi*(1-2*(y*512+delta)*step/65536))))
            u=(lon-90)*240-.5-origin.col_off
            v=(90-lat)*240-.5-origin.row_off
            rows,cols=np.meshgrid(v,u,indexing='ij')
            lights=map_coordinates(source,(rows,cols),order=1,output=np.uint8)
            (folder/f'{x}-{y}.dat').write_bytes(zlib.compress(lights.tobytes(),8))
        print(z,len(series),'tiles',sum(t.stat().st_size for t in folder.glob('*.dat'))//1024,'KiB')

if __name__=='__main__':build()
