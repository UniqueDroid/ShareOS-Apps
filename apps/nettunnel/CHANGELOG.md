# Changelog

## 1.1.0

- **WireGuard** ([ShareOS #230](https://github.com/UniqueDroid/ShareOS/issues/230)): neuer Reiter *WireGuard* (ShareOS 0.3.0-beta.20+, System-App „wireguard“, `ShareOS.vpn.wg`).
  - *Box als Endpunkt*: ein-/ausschalten, Adresse im Internet, Port (UDP), VPN-Netz, Heimnetz erreichbar; Hinweise zu Portfreigabe und Route. Pro Gerät ein Name → fertige Konfiguration als QR-Code (für die WireGuard-App des Handys), zum Herunterladen oder auf der Box speichern; verbundene Geräte mit letztem Kontakt und Datenmenge.
  - *Box verbindet sich*: WireGuard-Konfiguration (.conf) von der Box oder vom Computer einspielen (die Box entfernt Skripte und DNS), verbinden/trennen, gesamter Verkehr oder nur die Netze der Gegenstelle, beim Start verbinden.
- OpenVPN ist keine feste Voraussetzung mehr: wer nur WireGuard nutzt, braucht nur die System-App „wireguard“; fehlt eine, sagt es der jeweilige Reiter.
- Englische und andere Oberflächen: zusammengesetzte Meldungen (Gerät angelegt, verbinden, entfernen, Konfiguration eingespielt/heruntergeladen, Status des Servers) werden ganz übersetzt; Datum und Uhrzeit in der Sprache der Oberfläche statt immer deutsch (auch im OpenVPN-Reiter).

## 1.0.1

- Folgt den Farben von ShareOS: hell/dunkel und Akzentfarbe (bisher immer das eigene dunkle Farbschema); das Layout bleibt.
- Englisch, wenn die ShareOS-Oberfläche nicht auf Deutsch steht ([#74](https://github.com/UniqueDroid/ShareOS/issues/74)).

## 1.0.0

- First release (draft by Jan, made to work with the box): the box itself is the VPN client – OpenVPN from the system app `openvpn` (`"requires"`), controlled through `ShareOS.vpn` (permission `vpn`, admin accounts only, ShareOS 0.2.0-beta.6+). Shown inside the ShareOS interface (`embed`).
- Import `.ovpn` profiles from the box (file dialog) or from the computer, with user name and password when the profile asks for them; the box tells which lines it removed (scripts, plugins …).
- Connect, disconnect, state (tunnel address, server, since, traffic), log; per profile: everything through the tunnel or only the VPN networks, connect when the box starts.
- The header of ShareOS shows "VPN · <address>" while connected.
- Server mode ("Box als Server", `ShareOS.vpn.server`): switch on/off (also after a restart), address in the internet (DynDNS), port, UDP/TCP, VPN network, optionally the whole home network; hints for the port forwarding and the static route in the router. The box makes its own CA (EC keys, tls-crypt) on first use.
- Devices: add a device → a complete `.ovpn` profile is downloaded (or saved on the box) for the OpenVPN app of the phone or laptop; list with online state, VPN address and traffic; download the profile again; remove a device (its profile stops working at once). Server log.
