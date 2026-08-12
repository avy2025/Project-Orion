import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import { Box } from "@/pages/Box";
import CompanyIntelligence from "@/pages/CompanyIntelligence";
import ResearchCenter from "@/pages/ResearchCenter";
import Graph from "@/pages/Graph";
import Timeline from "@/pages/Timeline";
import Campaigns from "@/pages/Campaigns";
import Agents from "@/pages/Agents";
import Repository from "@/pages/Repository";
import Analytics from "@/pages/Analytics";
import Integrations from "@/pages/Integrations";
import Admin from "@/pages/Admin";
import Trust from "@/pages/Trust";

function Router() {
  return (
    <Switch>
      {/* Add pages below */}
      <Route path="/" component={Box} />
      <Route path="/intelligence" component={CompanyIntelligence} />
      <Route path="/research" component={ResearchCenter} />
      <Route path="/graph" component={Graph} />
      <Route path="/timeline" component={Timeline} />
      <Route path="/campaigns" component={Campaigns} />
      <Route path="/agents" component={Agents} />
      <Route path="/repository" component={Repository} />
      <Route path="/analytics" component={Analytics} />
      <Route path="/settings/integrations" component={Integrations} />
      <Route path="/admin" component={Admin} />
      <Route path="/trust" component={Trust} />
      {/* Fallback to 404 */}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
