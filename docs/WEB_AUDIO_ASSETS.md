# 工作台试听资源

源码包保留算法、WASM、MIDI 导出和测试。浏览器试听还需要两个独立资源，分别是 GeneralUser GS 音色库与 SpessaSynth AudioWorklet。它们仅用于 Web 试听。固件仍由 SAM5504 发声。

## 从已有工作台恢复

在解压后的项目根目录执行，先把第一行换成本机已有工作台的路径。只需复制两个文件，无需构建其他音色库。

```sh
source_root=/path/to/working/gemini-music-generate
mkdir -p public/gm128
cp -n "$source_root/public/gm128/GeneralUser-GS.sf2" public/gm128/
cp -n "$source_root/public/gm128/spessasynth_processor.min.js" public/gm128/
```

若只有正在运行的工作台，打开其站点根目录下的 `/gm128/GeneralUser-GS.sf2` 和 `/gm128/spessasynth_processor.min.js`，将两个文件按原名保存至解压项目的 `public/gm128/`。请从自己信任的实例获取。

## 校验本次使用的版本

```sh
shasum -a 256 -c <<'HASHES'
9575028c7a1f589f5770fccc8cff2734566af40cd26ed836944e9a5152688cfe  public/gm128/GeneralUser-GS.sf2
bb6d3306b32d5815c28262a29c983645c2fa8b52a6861ecc0c150bea66e84e2c  public/gm128/spessasynth_processor.min.js
HASHES
```

两个文件均显示 `OK` 后，安装项目依赖并执行 `npm run dev`。使用浏览器打开本机工作台，等待音色库加载完成。线上部署应使用 HTTPS，并确保这两个地址返回对应资源。若服务器将缺失的路径重写为首页，HTTP 200 也可能导致加载失败。
