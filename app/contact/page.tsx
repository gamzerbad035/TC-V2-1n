'use client'

import Link from "next/link"
import Image from "next/image"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Mail, Phone, MapPin, Clock, MessageSquare, HelpCircle, Building2, CheckCircle2 } from "lucide-react"

export default function ContactPage() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitSuccess, setSubmitSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    
    // Simulate form submission
    await new Promise(resolve => setTimeout(resolve, 1000))
    
    setIsSubmitting(false)
    setSubmitSuccess(true)
    
    // Reset form
    const form = e.target as HTMLFormElement
    form.reset()
    
    // Hide success message after 5 seconds
    setTimeout(() => setSubmitSuccess(false), 5000)
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-3">
            <Image src="/trustcoop-logo.png" alt="TrustCoop Logo" width={150} height={40} />
          </Link>
          <nav className="flex items-center gap-4">
            <Link href="/auth/login">
              <Button variant="ghost">Login</Button>
            </Link>
            <Link href="/auth/register-org">
              <Button className="bg-[#000080] hover:bg-[#000066]">Get Started</Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-muted/50 py-16">
        <div className="container mx-auto px-4 text-center">
          <h1 className="text-balance text-4xl font-bold tracking-tight text-foreground lg:text-5xl">Get in Touch</h1>
          <p className="mx-auto mt-4 max-w-2xl text-pretty text-lg text-muted-foreground">
            Have questions about TrustCoop? We're here to help your cooperative succeed.
          </p>
        </div>
      </section>

      {/* Contact Info & Form */}
      <section className="container mx-auto px-4 py-16">
        <div className="grid gap-12 lg:grid-cols-2">
          {/* Contact Information */}
          <div className="space-y-8">
            <div>
              <h2 className="text-2xl font-bold text-foreground">Contact Information</h2>
              <p className="mt-2 text-muted-foreground">
                Reach out to us through any of the following channels. We typically respond within 24 hours.
              </p>
            </div>

            <div className="space-y-6">
              <Card>
                <CardContent className="flex items-start gap-4 pt-6">
                  <div className="rounded-lg bg-[#000080]/10 p-3">
                    <Mail className="h-6 w-6 text-[#000080]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">Email Us</h3>
                    <p className="text-muted-foreground">support@trustcoopapp.com</p>
                    <p className="mt-1 text-sm text-muted-foreground">For general inquiries and support</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start gap-4 pt-6">
                  <div className="rounded-lg bg-[#000080]/10 p-3">
                    <Phone className="h-6 w-6 text-[#000080]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">Call Us</h3>
                    <p className="text-muted-foreground">+234 706 059 6914</p>
                    <p className="mt-1 text-sm text-muted-foreground">Monday - Friday, 9am - 5pm WAT</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start gap-4 pt-6">
                  <div className="rounded-lg bg-[#000080]/10 p-3">
                    <MapPin className="h-6 w-6 text-[#000080]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">Location</h3>
                    <p className="text-muted-foreground">No 1 Ogunsiji Close</p>
                    <p className="text-muted-foreground">S & P Estate, Ikeja, Lagos</p>
                    <p className="mt-1 text-sm text-muted-foreground">Serving cooperatives nationwide</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start gap-4 pt-6">
                  <div className="rounded-lg bg-[#000080]/10 p-3">
                    <Clock className="h-6 w-6 text-[#000080]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">Business Hours</h3>
                    <p className="text-muted-foreground">Monday - Friday: 9:00 AM - 5:00 PM</p>
                    <p className="mt-1 text-sm text-muted-foreground">Saturday: 10:00 AM - 2:00 PM</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Contact Form */}
          <div>
            <Card>
              <CardHeader>
                <CardTitle>Send us a Message</CardTitle>
                <CardDescription>
                  Fill out the form below and we'll get back to you as soon as possible.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {submitSuccess && (
                  <Alert className="mb-6 border-green-600 bg-green-50">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <AlertDescription className="text-green-800">
                      Thank you for contacting us! We've received your message and will get back to you within 24 hours.
                    </AlertDescription>
                  </Alert>
                )}
                
                <form className="space-y-6" onSubmit={handleSubmit}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="firstName">First Name</Label>
                      <Input id="firstName" placeholder="John" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastName">Last Name</Label>
                      <Input id="lastName" placeholder="Doe" required />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <Input id="email" type="email" placeholder="john@example.com" required />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone Number (Optional)</Label>
                    <Input id="phone" type="tel" placeholder="+234 XXX XXX XXXX" />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="cooperative">Cooperative Name (Optional)</Label>
                    <Input id="cooperative" placeholder="ABC Staff Cooperative Society" />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="subject">Subject</Label>
                    <Input id="subject" placeholder="How can we help you?" required />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="message">Message</Label>
                    <Textarea id="message" placeholder="Tell us more about your inquiry..." rows={5} required />
                  </div>

                  <Button 
                    type="submit" 
                    className="w-full bg-[#000080] hover:bg-[#000066]"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Sending..." : "Send Message"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="border-t border-border bg-muted/50 py-16">
        <div className="container mx-auto px-4">
          <h2 className="text-center text-2xl font-bold text-foreground">Frequently Asked Questions</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-muted-foreground">
            Quick answers to common questions about TrustCoop
          </p>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <HelpCircle className="h-5 w-5 text-[#000080]" />
                  <CardTitle className="text-lg">How do I register my cooperative?</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Click "Get Started" on our homepage, fill in your cooperative details, and complete the verification
                  process. You'll be up and running in minutes.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <MessageSquare className="h-5 w-5 text-[#000080]" />
                  <CardTitle className="text-lg">What support do you offer?</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  We offer email support for all plans, with priority and dedicated support for higher tiers. Our team
                  typically responds within 24 hours.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <Building2 className="h-5 w-5 text-[#000080]" />
                  <CardTitle className="text-lg">Is my data secure?</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Yes! We use bank-grade encryption and each cooperative's data is completely isolated. We're fully
                  compliant with Nigerian data protection regulations.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-12">
        <div className="container mx-auto px-4">
          <div className="grid gap-8 md:grid-cols-4">
            <div>
              <Image src="/trustcoop-logo.png" alt="TrustCoop Logo" width={120} height={32} />
              <p className="mt-4 text-sm text-muted-foreground">
                Digital cooperative management for Nigerian staff multipurpose cooperative societies.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Quick Links</h3>
              <ul className="mt-4 space-y-2 text-sm">
                <li>
                  <Link href="/" className="text-muted-foreground hover:text-[#000080]">
                    Home
                  </Link>
                </li>
                <li>
                  <Link href="/auth/register-org" className="text-muted-foreground hover:text-[#000080]">
                    Get Started
                  </Link>
                </li>
                <li>
                  <Link href="/auth/login" className="text-muted-foreground hover:text-[#000080]">
                    Login
                  </Link>
                </li>
                <li>
                  <Link href="/member" className="text-muted-foreground hover:text-[#000080]">
                    Member Portal
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Legal</h3>
              <ul className="mt-4 space-y-2 text-sm">
                <li>
                  <Link href="/terms" className="text-muted-foreground hover:text-[#000080]">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="text-muted-foreground hover:text-[#000080]">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="text-muted-foreground hover:text-[#000080]">
                    Contact Us
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Contact</h3>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                <li>support@trustcoopapp.com</li>
                <li>+234 706 059 6914</li>
                <li>No 1 Ogunsiji Close</li>
                <li>S & P Estate, Ikeja, Lagos</li>
              </ul>
            </div>
          </div>
          <div className="mt-8 border-t border-border pt-8 text-center text-sm text-muted-foreground">
            <p>© 2025 TrustCoop. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
