"""离线复现《过岬》。只从同目录加载 HTML 与 Canvas 源码。"""

import argparse
import base64
import json
from pathlib import Path
from subprocess import Popen, PIPE, check_output, run
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

SOURCE = Path(__file__).resolve().parent
FPS, COUNT = 30, 720
FFMPEG = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin"]


def render(folder, quality):
    poster, movie = folder / "coast.jpg", folder / "coast.mp4"
    source = folder / "render.mp4"
    command = FFMPEG + [
        "-f", "image2pipe", "-framerate", str(FPS), "-vcodec", "png", "-i", "pipe:0",
        "-an", "-map_metadata", "-1", "-vf", "scale=out_color_matrix=bt709",
        "-c:v", "libx264", "-preset", "slow", "-tune", "animation", "-crf", str(quality), "-threads", "4",
        "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-colorspace", "bt709", "-g", str(2 * FPS), "-movflags", "+faststart", str(source)
    ]
    with sync_playwright() as engine:
        browser = engine.chromium.launch(headless=True, args=["--disable-gpu"])
        page = browser.new_page(viewport={"width": 1280, "height": 720}, offline=True)
        page.route("**/*", lambda route: route.continue_() if
                   route.request.url.startswith(SOURCE.as_uri() + "/") else route.abort())
        page.goto((SOURCE / "preview.html").as_uri())
        with Popen(command, stdin=PIPE) as encoder:
            for index in range(COUNT):
                data = base64.b64decode(page.evaluate("n => frame(n)", index))
                encoder.stdin.write(data)
                if (index + 1) % 60 == 0:
                    print(f"已绘制 {index + 1}/{COUNT} 帧", flush=True)
        browser.close()
        if encoder.returncode:
            raise RuntimeError("视频编码失败")
    # 直接复制视频流。补齐编码器可能遗漏的色彩标记并前置索引。
    run(FFMPEG + [
        "-i", str(source), "-map_metadata", "-1", "-c", "copy", "-bsf:v",
        "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1",
        "-movflags", "+faststart", str(movie)
    ], check=True)
    check(movie)
    # 从成片首帧制海报，按 JPEG 的全范围亮度和色彩矩阵转换。
    run(FFMPEG + [
        "-i", str(movie), "-map_metadata", "-1", "-vf",
        "scale=in_color_matrix=bt709:out_color_matrix=bt601:out_range=full,format=yuvj444p",
        "-q:v", "3", "-huffman", "optimal", "-frames:v", "1", "-update", "1", str(poster)
    ], check=True)
    return poster, movie


def check(movie):
    report = json.loads(check_output([
        "ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(movie)
    ]))
    track, = report["streams"]
    expected = {"codec_type": "video", "codec_name": "h264", "pix_fmt": "yuv420p",
                "width": 1280, "height": 720, "avg_frame_rate": f"{FPS}/1",
                "nb_frames": str(COUNT), "color_space": "bt709", "color_primaries": "bt709",
                "color_transfer": "bt709"}
    if any(track.get(key) != value for key, value in expected.items()):
        raise ValueError("轨道参数有误")
    if float(report["format"]["duration"]) != COUNT / FPS:
        raise ValueError("时长有误")
    data = movie.read_bytes()
    if not 0 < data.index(b"moov") < data.index(b"mdat"):
        raise ValueError("索引应在视频数据之前")
    print(f"轨道验证通过，文件大小为 {len(data):,} 字节")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=SOURCE.parents[1] / "media",
                        help="存放 coast.jpg 和 coast.mp4 的目录")
    parser.add_argument("--replace", action="store_true", help="允许替换之前的同名生成文件")
    parser.add_argument("--crf", type=int, default=24, help="x264 的恒定质量参数")
    opts = parser.parse_args()
    opts.output.mkdir(parents=True, exist_ok=True)
    if not opts.replace and any((opts.output / f).exists() for f in ("coast.mp4", "coast.jpg")):
        parser.error("同名文件已存在。可改用 --output 指定新目录，或加 --replace 重新生成。")
    with TemporaryDirectory(dir=opts.output) as staging:
        for path in render(Path(staging), opts.crf):
            path.replace(opts.output / path.name)
