# Windows Utility Dashboard

A comprehensive desktop utility application that combines system monitoring, media conversion, and downloading capabilities into a single, efficient dashboard interface.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Tauri](https://img.shields.io/badge/Tauri-2.0-blue)](https://v2.tauri.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)

![Windows Utility Dashboard](./assets/dashboard.webp)

## Features

### System Monitoring
- **Real-time Performance Metrics**: CPU, memory, disk, and network usage with live charts
- **GPU Monitoring**: Multi-GPU support with temperature and utilization tracking (NVIDIA, AMD, Intel)
- **Process Management**: View, sort, and terminate running processes
- **Hardware Information**: Detailed system specifications and component details
- **Clipboard History**: Event-driven clipboard monitoring with search and management

### Media Conversion
- **Universal Format Support**: Convert between 50+ image, video, and audio formats
- **Batch Processing**: Convert multiple files or entire folders recursively
- **Drag & Drop Interface**: Intuitive file selection and management
- **Quality Control**: Format-specific encoding options and quality settings

### Download Manager
- **Multi-Platform Support**: YouTube, TikTok, and Instagram downloads
- **Playlist Support**: Download entire YouTube playlists with progress tracking
- **Queue Management**: Concurrent download limiting with auto-start
- **Quality Selection**: Choose from 360p to 4K resolutions
- **Real-time Progress**: Live download status and speed tracking

## Installation

### Prerequisites
- Windows 10 or later
- **FFmpeg**: Required for media conversion. Must be installed and accessible in the system's PATH. Download from [ffmpeg.org](https://ffmpeg.org/download.html).
- **yt-dlp**: Required for video downloads. Must be installed and accessible in the system's PATH. Download from the [official GitHub repository](https://github.com/yt-dlp/yt-dlp).

### Download
Download the latest release from the [Releases](https://github.com/yourusername/windows-utility-dashboard/releases) page.

## Building from Source

### Requirements
- [Node.js](https://nodejs.org/) 18 or later
- [Rust](https://www.rust-lang.org/) 1.70 or later
- [pnpm](https://pnpm.io/) (recommended) or npm
- FFmpeg and yt-dlp available in your PATH.

### Development

1. Clone the repository:
```bash
git clone https://github.com/yourusername/windows-utility-dashboard.git
cd windows-utility-dashboard
```

2. Install dependencies:
```bash
npm install
```

3. Run in development mode:
```bash
npm run tauri dev
```

### Production Build

Build the application for release:
```bash
npm run tauri build
```

The installer will be generated in `src-tauri/target/release/bundle/`.

## Technology Stack

### Frontend
- **Framework**: [Next.js 16](https://nextjs.org/) with App Router
- **UI**: [TailwindCSS 4](https://tailwindcss.com/)
- **Charts**: [ApexCharts](https://apexcharts.com/)
- **TypeScript**: Type-safe development

### Backend
- **Runtime**: [Tauri 2.0](https://v2.tauri.app/)
- **Language**: Rust
- **System APIs**: Windows WMI, DXGI, NVAPI
- **Media Processing**: FFmpeg (via system call)
- **Downloads**: yt-dlp (via system call)

## Legal Notices

### Third-Party Software

This application integrates with:
- **FFmpeg** (LGPL 2.1+) - Media conversion engine
- **yt-dlp** (Unlicense) - Video download utility

Users must install these tools separately and agree to their respective licenses.

### Download Disclaimer

This tool uses yt-dlp for downloading media from supported platforms. **Users are responsible for complying with the Terms of Service of the respective platforms and applicable copyright laws.** This software is intended for personal use only and should not be used to download content without proper authorization.

## Acknowledgments

Inspired by:
- [HardwareVisualizer](https://github.com/shm11C3/HardwareVisualizer) by shm11C3 (MIT)
- [NeoHtop](https://github.com/Abdenasser/neohtop) by Abdenasser (MIT)

UI components based on:
- [TailAdmin](https://github.com/TailAdmin/free-nextjs-admin-dashboard) (MIT)

## Performance Targets

- **Memory Usage**: <100MB during idle
- **CPU Usage**: <2% during monitoring
- **Startup Time**: <3 seconds on modern hardware
- **Update Frequency**: 1-2 second real-time updates

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

For issues and feature requests, please use the [GitHub Issues](https://github.com/yourusername/windows-utility-dashboard/issues) page.
