import { Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from './shared/header/header.component';
import { SideNavComponent } from './shared/components/side-nav/side-nav.component';
import { LaunchSimulationService } from './core/services/launch-simulation.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [HeaderComponent, SideNavComponent, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  constructor(private launchSimulationService: LaunchSimulationService) {}

  ngOnInit(): void {
    this.launchSimulationService.warmUp();
  }
}
