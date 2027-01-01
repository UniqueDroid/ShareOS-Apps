# SensorBoard

Shows the values of sensors that reach the MQTT broker of the box (system app
`mosquitto`, topics `sensors/<device>/…`): the current values per device and
their history as graphs.

- **Day, week, month, year** – with ‹ and › further back. Of a day every
  value is drawn (with very many sensors the mean of five minutes), of a week or
  a month the mean of each hour, of a year that of each day. With only one
  device shown, the band is the range from lowest to highest value.
- One graph per kind of value (temperature, humidity …) with all devices in it;
  a click on a name hides or shows its line.
- **Limits** per value (⚙): below or above, the card and a line at the top say
  so. This is checked while the app is open; it sends no messages.
- Names, units and limits are kept in `sensorboard/settings.json` in your
  personal folder on the box.
- The current values and the graph of the last 24 hours come from the memory of
  the box and do not wake a sleeping drive. The longer graphs are read from the
  drive, when you open them.

Needs ShareOS 0.4.0-beta.5 with *Services → MQTT* switched on and
"Keep the values of the sensors". Permission `sensors`: reading only, for
every account.
