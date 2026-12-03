import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { MapPin, Satellite, Truck } from 'lucide-react';

interface GPSTrackingPlaceholderProps {
  vehicleCount?: number;
}

/**
 * Honest empty state until a GPS provider is configured. Journey checkpoints
 * remain available in Journey Management; this panel must not imply live GPS
 * coordinates from placeholder map markers.
 */
export const GPSTrackingPlaceholder = ({ vehicleCount = 0 }: GPSTrackingPlaceholderProps) => (
  <div className="space-y-6">
    <div>
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <Satellite className="h-5 w-5 text-primary" />
        GPS Tracking
      </h2>
      <p className="text-sm text-muted-foreground">Live device locations for the fleet</p>
    </div>

    <Alert>
      <Satellite className="h-4 w-4" />
      <AlertDescription>
        No GPS provider is configured. Live coordinates and route history will appear here after a
        tracking provider and vehicle devices are connected. Use Journey Management to record trip
        status and checkpoints in the meantime.
      </AlertDescription>
    </Alert>

    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MapPin className="h-4 w-4" />
          Live map
        </CardTitle>
        <CardDescription>There are no verified GPS positions to display.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/20 p-6 text-center">
          <MapPin className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">Location feed unavailable</p>
          <p className="max-w-lg text-sm text-muted-foreground">
            No map markers are shown until the system receives real coordinates from a connected GPS
            device.
          </p>
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Truck className="h-4 w-4" />
          Fleet tracking readiness
        </CardTitle>
        <CardDescription>{vehicleCount} fleet vehicle{vehicleCount === 1 ? '' : 's'} registered</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Vehicle registration does not confirm GPS capability. Connect a provider and assign devices
        before relying on live tracking or geofence alerts.
      </CardContent>
    </Card>
  </div>
);
