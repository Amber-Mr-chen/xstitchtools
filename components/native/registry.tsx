import type { ComponentType } from "react";
import type { Route, SiteConfig } from "../../lib/site-config";
import type { PageContent } from "../../lib/content";
import HomePage from './HomePage';import PricingPage from './PricingPage';import AboutPage from './AboutPage';import ContactPage from './ContactPage';import PrivacyPage from './PrivacyPage';import TermsPage from './TermsPage';import RefundsPage from './RefundsPage';import CookiesPage from './CookiesPage';import RefundPage from './RefundPage';
export type NativeRouteProps={route:Route;content:PageContent;config:SiteConfig};
export const nativeRoutes:Record<string,ComponentType<NativeRouteProps>>={'/':HomePage,'/pricing/':PricingPage,'/about/':AboutPage,'/contact/':ContactPage,'/privacy/':PrivacyPage,'/terms/':TermsPage,'/refunds/':RefundsPage,'/cookies/':CookiesPage,'/refund/':RefundPage};
