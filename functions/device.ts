const DEVICES = ["mobile", "tablet", "desktop"] as const;

type Device = (typeof DEVICES)[number];

function isDevice(value: string): value is Device {
  return (DEVICES as readonly string[]).includes(value);
}

/** Phone, tablet, or desktop. Prefers the page's own reading, then the User-Agent. */
export function deviceFrom(request: Request, claimed?: string): Device {
  if (claimed && isDevice(claimed)) return claimed;
  const ua = request.headers.get("User-Agent") || "";
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) return "tablet";
  if (/Android/i.test(ua) && !/Mobile/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return "mobile";
  return "desktop";
}
