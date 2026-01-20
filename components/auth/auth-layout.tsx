"use client"

import type React from "react"
import Image from "next/image"
import Link from "next/link"
import { Shield, Wallet, Users, TrendingUp } from "lucide-react"

interface AuthLayoutProps {
  children: React.ReactNode
  title: string
  subtitle: string
  showFeatures?: boolean
}

const features = [
  {
    icon: Shield,
    title: "Bank-Grade Security",
    description: "Your data is protected with enterprise-level encryption",
  },
  {
    icon: Wallet,
    title: "Digital Wallets",
    description: "Manage funds with instant transfers and real-time tracking",
  },
  {
    icon: Users,
    title: "Member Management",
    description: "Efficiently organize and track all cooperative members",
  },
  {
    icon: TrendingUp,
    title: "Loan Processing",
    description: "Streamlined loan applications and disbursements",
  },
]

export function AuthLayout({ children, title, subtitle, showFeatures = true }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-[#0a0f1c] flex">
      {/* Left Panel - Features (hidden on mobile) */}
      {showFeatures && (
        <div className="hidden lg:flex lg:w-1/2 xl:w-[55%] relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-[#000080]/20 via-[#0a0f1c] to-[#1a0c5b]/20" />
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#000080]/10 rounded-full blur-3xl animate-pulse-glow" />
          <div
            className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-[#1a0c5b]/10 rounded-full blur-3xl animate-pulse-glow"
            style={{ animationDelay: "1.5s" }}
          />

          {/* Grid pattern overlay */}
          <div
            className="absolute inset-0 opacity-[0.03]"
            style={{
              backgroundImage: `linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px),
                             linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)`,
              backgroundSize: "60px 60px",
            }}
          />

          <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16">
            {/* Logo */}
            <div>
              <Link href="/" className="inline-flex items-center gap-3 group">
                <div className="relative">
                  <Image
                    src="/trustcoop-logo.png"
                    alt="TrustCoop"
                    width={180}
                    height={50}
                    className="brightness-0 invert"
                  />
                </div>
              </Link>
            </div>

            {/* Main content */}
            <div className="flex-1 flex flex-col justify-center max-w-lg">
              <h1 className="text-4xl xl:text-5xl font-bold text-white leading-tight mb-6">
                The complete platform to{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#6366f1] to-[#818cf8]">
                  manage cooperatives
                </span>
              </h1>
              <p className="text-lg text-gray-400 mb-12 leading-relaxed">
                Empower your cooperative society with modern tools for member management, loan processing, and financial
                tracking. Built for Nigerian cooperatives.
              </p>

              {/* Features grid - Updated hover colors from emerald to navy */}
              <div className="grid grid-cols-2 gap-6">
                {features.map((feature, index) => (
                  <div
                    key={feature.title}
                    className="group p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:bg-white/[0.05] hover:border-[#6366f1]/30 transition-all duration-300"
                    style={{ animationDelay: `${index * 0.1}s` }}
                  >
                    <feature.icon className="h-8 w-8 text-[#6366f1] mb-3" />
                    <h3 className="text-white font-semibold mb-1">{feature.title}</h3>
                    <p className="text-sm text-gray-500">{feature.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom stats */}
            <div className="flex gap-12 pt-8 border-t border-white/[0.06]">
              <div>
                <div className="text-3xl font-bold text-white">500+</div>
                <div className="text-sm text-gray-500">Cooperatives</div>
              </div>
              <div>
                <div className="text-3xl font-bold text-white">50K+</div>
                <div className="text-sm text-gray-500">Members</div>
              </div>
              <div>
                <div className="text-3xl font-bold text-white">₦2B+</div>
                <div className="text-sm text-gray-500">Processed</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Right Panel - Form */}
      <div className={`flex-1 flex flex-col ${showFeatures ? "lg:w-1/2 xl:w-[45%]" : "w-full"}`}>
        {/* Mobile logo */}
        <div className="lg:hidden p-6">
          <Link href="/">
            <Image src="/trustcoop-logo.png" alt="TrustCoop" width={140} height={40} className="brightness-0 invert" />
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
          <div className="w-full max-w-md">
            {/* Header */}
            <div className="mb-8">
              <h2 className="text-2xl lg:text-3xl font-bold text-white mb-2">{title}</h2>
              <p className="text-gray-400">{subtitle}</p>
            </div>

            {/* Form content */}
            {children}
          </div>
        </div>

        {/* Footer - Updated link colors from emerald to indigo */}
        <div className="p-6 text-center">
          <p className="text-sm text-gray-500">
            By continuing, you agree to our{" "}
            <Link href="/terms" className="text-[#6366f1] hover:text-[#818cf8] transition-colors">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-[#6366f1] hover:text-[#818cf8] transition-colors">
              Privacy Policy
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
