import { Routes } from '@angular/router';
import { ReferenciasList } from './pages/referencias-list/referencias-list';
import { MidiTimeline } from './components/midi-timeline/midi-timeline';
import { PerformanceUpload } from './pages/performance-upload/performance-upload';


export const routes: Routes = [
  { path: '', component: ReferenciasList },
  { path: 'referencias-list', component: ReferenciasList },
  {
    path: 'upload/:refId',
    component: PerformanceUpload
  }
];