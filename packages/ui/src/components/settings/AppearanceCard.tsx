/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { Card, CardContent, CardHeader, CardTitle, ThemeSelector } from '@template/ui/components';

export const AppearanceCard = () => (
  <Card>
    <CardHeader>
      <CardTitle>Appearance</CardTitle>
    </CardHeader>
    <CardContent>
      <ThemeSelector />
    </CardContent>
  </Card>
);
