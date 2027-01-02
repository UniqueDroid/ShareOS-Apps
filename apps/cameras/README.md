# Cameras

Live view of the IP cameras that the box relays with the system app `mediamtx`
or `go2rtc`.

- **Grid** with the small picture of each camera, where it has one, and
  **Large** with the full one.
- **RTSP cameras:** add, change and remove them. The password of a camera goes
  to the box and is never shown again.
- The streams run only while the app is visible. A camera in picture in picture
  goes on when the tab is in the background.
- The box does not convert video. If the browser cannot play a camera (H.265),
  the app shows the stream address for another app that plays network streams.
- With HTTPS the streams come from another port with the certificate of the box.
  If the browser refuses it, the app says so and links to that port.

Needs ShareOS 0.3.0-beta.21, MediaMTX or go2rtc from the store and an
administrator account (permission `camera`).
