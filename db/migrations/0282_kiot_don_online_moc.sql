-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 08:51 AM Johnny Chu - Chu Hoàng Anh] L2-MOC-BOT — mốc "có gì mới" của bot theo thứ tự COMMIT. id cấp lúc INSERT nên giao dịch có id nhỏ có thể commit sau; bot đọc qua rồi thì mất hẳn việc đó.
-- moc cấp ở cuối giao dịch, từng đơn vị một, khi mọi khoá khác đã lấy xong nên không chờ vòng; khoá nhả sau khi commit nên moc lớn hơn luôn thấy được sau.
ALTER TABLE kiot_online_event ADD COLUMN IF NOT EXISTS moc bigint;
UPDATE kiot_online_event e SET moc = x.n FROM (SELECT id, row_number() OVER (PARTITION BY tenant_id ORDER BY id) AS n FROM kiot_online_event) x WHERE x.id = e.id AND e.moc IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS kiot_online_event_moc ON kiot_online_event (tenant_id, moc);

CREATE OR REPLACE FUNCTION kiot_online_event_cap_moc() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('kiot.online-moc:' || NEW.tenant_id, 0));
  UPDATE kiot_online_event SET moc = (SELECT coalesce(max(moc), 0) + 1 FROM kiot_online_event WHERE tenant_id = NEW.tenant_id) WHERE id = NEW.id;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS kiot_online_event_moc ON kiot_online_event;
CREATE CONSTRAINT TRIGGER kiot_online_event_moc AFTER INSERT ON kiot_online_event DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION kiot_online_event_cap_moc();
